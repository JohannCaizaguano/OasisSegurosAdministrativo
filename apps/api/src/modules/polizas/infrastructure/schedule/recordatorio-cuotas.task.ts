import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';

import {
  AVISOS_PERSONAL,
  type AvisosPersonalPort,
} from '../../../notificaciones/application/ports/avisos-personal.port';
import { fechaParaCorreo } from '../../../notificaciones/domain/correo';
import {
  REGISTRO_TAREAS,
  type RegistroTareasPort,
} from '../../../sistema/application/ports/registro-tareas.port';
import { EnviarRecordatoriosCuotasUseCase } from '../../application/use-cases/enviar-recordatorios-cuotas.use-case';

const TAREA = 'recordatorio-cuotas';

/** HU-40 y HU-79: recordatorios diarios a las 08:00 de Ecuador y resumen para los ADMIN. */
@Injectable()
export class RecordatorioCuotasTask {
  constructor(
    private readonly recordatorios: EnviarRecordatoriosCuotasUseCase,
    @Inject(AVISOS_PERSONAL) private readonly avisos: AvisosPersonalPort,
    @Inject(REGISTRO_TAREAS) private readonly registro: RegistroTareasPort,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RecordatorioCuotasTask.name);
  }

  @Cron('0 8 * * *', { name: TAREA, timeZone: 'America/Guayaquil' })
  async ejecutar(): Promise<void> {
    try {
      const resultado = await this.recordatorios.ejecutar();
      await this.registro.registrar(TAREA, {
        estado: 'OK',
        detalle: `${resultado.enviados} enviados, ${resultado.omitidos} omitidos`,
        duracionMs: resultado.duracionMs,
      });
      this.logger.info({ tarea: TAREA, ...resultado }, 'Recordatorios de cuotas por vencer');

      if (resultado.enviados + resultado.omitidos > 0) {
        const fecha = fechaParaCorreo(resultado.fechaObjetivo);
        await this.avisos.notificar({
          tipo: 'cuotas-por-vencer',
          clave: resultado.fechaObjetivo,
          asunto: `Cuotas por vencer el ${fecha}`,
          titulo: 'Cuotas próximas a vencer',
          mensaje: `Vencen ${resultado.enviados + resultado.omitidos} cuota(s) el ${fecha}. Se enviaron ${resultado.enviados} recordatorios y se omitieron ${resultado.omitidos}.`,
          enlace: '/cartera',
        });
      }
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      await this.registro.registrar(TAREA, {
        estado: 'ERROR',
        detalle: mensaje,
        duracionMs: null,
      });
      this.logger.error({ tarea: TAREA, err: error }, 'Fallaron los recordatorios de cuotas');
    }
  }
}
