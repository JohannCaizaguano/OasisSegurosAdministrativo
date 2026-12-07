import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PinoLogger } from 'nestjs-pino';

import { MarcarPolizasVencidasUseCase } from '../../application/use-cases/marcar-polizas-vencidas.use-case';

const TAREA = 'vencimiento-polizas';

/** HU-66: todos los días a las 00:05 de Ecuador continental, en el worker. */
@Injectable()
export class VencimientoPolizasTask {
  constructor(
    private readonly marcarVencidas: MarcarPolizasVencidasUseCase,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(VencimientoPolizasTask.name);
  }

  @Cron('5 0 * * *', { name: TAREA, timeZone: 'America/Guayaquil' })
  async marcar(): Promise<void> {
    try {
      const resultado = await this.marcarVencidas.ejecutar();
      this.logger.info({ tarea: TAREA, ...resultado }, 'Vencimiento diario de pólizas');
    } catch (error) {
      this.logger.error({ tarea: TAREA, err: error }, 'Falló el vencimiento diario de pólizas');
    }
  }
}
