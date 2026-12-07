import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';

import { MarcarPolizasVencidasUseCase } from '../../application/use-cases/marcar-polizas-vencidas.use-case';
import { VencimientoPolizasTask } from './vencimiento-polizas.task';

function crear(ejecutar: jest.Mock) {
  const logger = { setContext: jest.fn(), info: jest.fn(), error: jest.fn() };
  const tarea = new VencimientoPolizasTask(
    { ejecutar } as unknown as MarcarPolizasVencidasUseCase,
    logger as unknown as PinoLogger,
  );
  return { tarea, logger };
}

describe('VencimientoPolizasTask (HU-66)', () => {
  it('registra la ejecución con las pólizas actualizadas y la duración', async () => {
    const { tarea, logger } = crear(
      jest.fn().mockResolvedValue({ actualizadas: 4, duracionMs: 12 }),
    );

    await tarea.marcar();

    expect(logger.info).toHaveBeenCalledWith(
      { tarea: 'vencimiento-polizas', actualizadas: 4, duracionMs: 12 },
      expect.any(String),
    );
  });

  it('ante un error lo registra sin lanzar', async () => {
    const { tarea, logger } = crear(jest.fn().mockRejectedValue(new Error('base caída')));

    await expect(tarea.marcar()).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ tarea: 'vencimiento-polizas', err: expect.any(Error) }),
      expect.any(String),
    );
  });

  it('se programa a las 00:05 de America/Guayaquil', async () => {
    const modulo = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        VencimientoPolizasTask,
        { provide: MarcarPolizasVencidasUseCase, useValue: { ejecutar: jest.fn() } },
        { provide: PinoLogger, useValue: { setContext: jest.fn() } },
      ],
    }).compile();
    await modulo.init();

    const trabajo = modulo.get(SchedulerRegistry).getCronJob('vencimiento-polizas');
    expect(trabajo.cronTime.source).toBe('5 0 * * *');
    expect(trabajo.cronTime.timeZone).toBe('America/Guayaquil');
    await modulo.close();
  });
});
