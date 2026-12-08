import { Inject, Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';

import { MetricsService } from '../../../../infrastructure/metrics/metrics.service';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import {
  REGISTRO_TAREAS,
  type RegistroTareasPort,
  type ResultadoEjecucionTarea,
} from '../../../sistema/application/ports/registro-tareas.port';
import {
  CONFIG_CADENA,
  type ConfiguracionCadenaPort,
} from '../../application/ports/configuracion-cadena.port';
import { ReencolarPendientesUseCase } from '../../application/use-cases/reencolar-pendientes.use-case';

const TAREA = 'barrido-pendientes';
const INTERVALO_MS = 30_000;

/**
 * Barrido del outbox cada 30 s: reencola los recibos en PENDIENTE_ANCLAJE con
 * más de 60 s de antigüedad (recuperación ante caídas del worker o de Redis).
 */
@Injectable()
export class BarridoPendientesTask {
  private enCurso = false;

  constructor(
    private readonly reencolar: ReencolarPendientesUseCase,
    private readonly metrics: MetricsService,
    @Inject(CONFIG_CADENA) private readonly cadena: ConfiguracionCadenaPort,
    @Inject(REGISTRO_TAREAS) private readonly registro: RegistroTareasPort,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BarridoPendientesTask.name);
  }

  @Interval(INTERVALO_MS)
  async barrer(): Promise<void> {
    if (this.enCurso) {
      return;
    }
    this.enCurso = true;
    try {
      const resultado = await this.reencolar.ejecutar();
      this.metrics.recibosPendientes.set(
        { red: String(this.cadena.chainId) },
        resultado.pendientes,
      );
      await this.anotar({
        estado: 'OK',
        detalle: `${resultado.reencolados} reencolados, ${resultado.anulaciones} anulaciones`,
        duracionMs: null,
      });
      if (resultado.reencolados > 0 || resultado.anulaciones > 0) {
        this.logger.info(resultado, 'Barrido de recibos pendientes');
      }
    } catch (error) {
      await this.anotar({
        estado: 'ERROR',
        detalle: error instanceof Error ? error.message : String(error),
        duracionMs: null,
      });
      this.logger.error({ err: error }, 'Falló el barrido de recibos pendientes');
    } finally {
      this.enCurso = false;
    }
  }

  /** Acotado: un Redis colgado no puede mantener `enCurso` bloqueado para siempre. */
  private async anotar(resultado: ResultadoEjecucionTarea): Promise<void> {
    try {
      await conTiempoLimite(this.registro.registrar(TAREA, resultado), 'Registro de tarea');
    } catch (error) {
      this.logger.warn({ err: error }, 'No se pudo registrar el barrido de recibos pendientes');
    }
  }
}
