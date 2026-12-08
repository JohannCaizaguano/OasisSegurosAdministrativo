import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';

import { SaldoOperadoraTask } from '../../../recibos/infrastructure/blockchain/saldo-operadora.task';
import { BarridoPendientesTask } from '../../../recibos/infrastructure/queue/barrido-pendientes.task';
import { RecordatorioCuotasTask } from '../../../polizas/infrastructure/schedule/recordatorio-cuotas.task';
import { VencimientoCuotasTask } from '../../../polizas/infrastructure/schedule/vencimiento-cuotas.task';
import { VencimientoPolizasTask } from '../../../polizas/infrastructure/schedule/vencimiento-polizas.task';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import {
  REGISTRO_TAREAS,
  type RegistroTareasPort,
} from '../../application/ports/registro-tareas.port';
import { buscarTareaSistema, type NombreTareaSistema } from '../../domain/tareas';

const INTERVALO_SOLICITUDES_MS = 2_000;
const INTERVALO_LATIDO_MS = 30_000;
const MAXIMO_POR_TANDA = 10;

/**
 * HU-56: el panel pide una ejecución manual en Redis y el worker la atiende aquí. También
 * publica el latido que permite al API saber que el worker está vivo.
 */
@Injectable()
export class TareasSistemaTask implements OnApplicationBootstrap {
  constructor(
    private readonly cuotas: VencimientoCuotasTask,
    private readonly polizas: VencimientoPolizasTask,
    private readonly barrido: BarridoPendientesTask,
    private readonly saldo: SaldoOperadoraTask,
    private readonly recordatorios: RecordatorioCuotasTask,
    @Inject(REGISTRO_TAREAS) private readonly registro: RegistroTareasPort,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TareasSistemaTask.name);
  }

  onApplicationBootstrap(): void {
    void this.latir();
  }

  @Interval(INTERVALO_SOLICITUDES_MS)
  async procesar(): Promise<void> {
    let solicitadas: string[];
    try {
      solicitadas = await conTiempoLimite(
        this.registro.tomarSolicitudes(MAXIMO_POR_TANDA),
        'Redis',
      );
    } catch (error) {
      // Sin Redis no hay solicitudes que atender; la tarea programada no debe romperse.
      this.logger.warn({ err: error }, 'No se pudieron leer las tareas solicitadas');
      return;
    }
    for (const nombre of solicitadas) {
      const definicion = buscarTareaSistema(nombre);
      if (!definicion) {
        this.logger.warn({ tarea: nombre }, 'Solicitud de tarea desconocida');
        continue;
      }
      if (!definicion.ejecutable) {
        // Solo corre en su horario: una petición por la cola no puede saltárselo.
        this.logger.warn({ tarea: nombre }, 'Solicitud de tarea no ejecutable ignorada');
        continue;
      }
      await this.ejecutar(definicion.nombre);
    }
  }

  @Interval(INTERVALO_LATIDO_MS)
  async latir(): Promise<void> {
    try {
      await conTiempoLimite(this.registro.registrarLatido(), 'Redis');
    } catch (error) {
      this.logger.warn({ err: error }, 'No se pudo publicar el latido del worker');
    }
  }

  /** El `switch` cubre el catálogo: un nombre nuevo sin atención no compila. */
  private ejecutar(nombre: NombreTareaSistema): Promise<void> {
    switch (nombre) {
      case 'vencimiento-cuotas':
        return this.cuotas.marcar();
      case 'vencimiento-polizas':
        return this.polizas.marcar();
      case 'barrido-pendientes':
        return this.barrido.barrer();
      case 'saldo-operadora':
        return this.saldo.actualizar();
      case 'recordatorio-cuotas':
        // No ejecutable: el cron de la tarea lo corre en su horario.
        return Promise.resolve();
    }
  }
}
