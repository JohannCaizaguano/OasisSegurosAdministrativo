import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';

import {
  REGISTRO_TAREAS,
  type RegistroTareasPort,
} from '../../../sistema/application/ports/registro-tareas.port';
import { MarcarCuotasVencidasUseCase } from '../../application/use-cases/marcar-cuotas-vencidas.use-case';

const TAREA = 'vencimiento-cuotas';

/** HU-37 (D14): todos los días a las 00:05 de Ecuador continental, en el worker. */
@Injectable()
export class VencimientoCuotasTask {
  constructor(
    private readonly marcarVencidas: MarcarCuotasVencidasUseCase,
    @Inject(REGISTRO_TAREAS) private readonly registro: RegistroTareasPort,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VencimientoCuotasTask.name);
  }

  @Cron('5 0 * * *', { name: TAREA, timeZone: 'America/Guayaquil' })
  async marcar(): Promise<void> {
    try {
      const resultado = await this.marcarVencidas.ejecutar();
      await this.registro.registrar(TAREA, {
        estado: 'OK',
        detalle: `${resultado.actualizadas} cuotas`,
        duracionMs: resultado.duracionMs,
      });
      this.logger.info({ tarea: TAREA, ...resultado }, 'Vencimiento diario de cuotas');
    } catch (error) {
      await this.registro.registrar(TAREA, {
        estado: 'ERROR',
        detalle: error instanceof Error ? error.message : String(error),
        duracionMs: null,
      });
      this.logger.error({ tarea: TAREA, err: error }, 'Falló el vencimiento diario de cuotas');
    }
  }
}
