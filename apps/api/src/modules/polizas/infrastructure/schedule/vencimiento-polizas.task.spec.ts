import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';

import { REGISTRO_TAREAS } from '../../../sistema/application/ports/registro-tareas.port';
import { MarcarPolizasVencidasUseCase } from '../../application/use-cases/marcar-polizas-vencidas.use-case';
import { VencimientoPolizasTask } from './vencimiento-polizas.task';

function crear(ejecutar: jest.Mock) {
  const logger = { setContext: jest.fn(), info: jest.fn(), error: jest.fn() };
  const registro = { registrar: jest.fn().mockResolvedValue(undefined) };
  const tarea = new VencimientoPolizasTask(
    { ejecutar } as unknown as MarcarPolizasVencidasUseCase,
    registro as never,
    logger as unknown as PinoLogger,
  );
  return { tarea, logger, registro };
}

describe('VencimientoPolizasTask (HU-66)', () => {
  it('registra la ejecución con las pólizas actualizadas y la duración', async () => {
    const { tarea, logger, registro } = crear(
      jest.fn().mockResolvedValue({ actualizadas: 4, duracionMs: 12 }),
    );

    await tarea.marcar();

    expect(registro.registrar).toHaveBeenCalledWith('vencimiento-polizas', {
      estado: 'OK',
      detalle: '4 pólizas',
      duracionMs: 12,
    });
    expect(logger.info).toHaveBeenCalledWith(
      { tarea: 'vencimiento-polizas', actualizadas: 4, duracionMs: 12 },
      expect.any(String),
    );
  });

  it('ante un error lo registra sin lanzar', async () => {
    const { tarea, logger, registro } = crear(jest.fn().mockRejectedValue(new Error('base caída')));

    await expect(tarea.marcar()).resolves.toBeUndefined();
    expect(registro.registrar).toHaveBeenCalledWith('vencimiento-polizas', {
      estado: 'ERROR',
      detalle: 'base caída',
      duracionMs: null,
    });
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
        { provide: REGISTRO_TAREAS, useValue: { registrar: jest.fn() } },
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
