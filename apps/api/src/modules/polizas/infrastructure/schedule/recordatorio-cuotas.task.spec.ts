import { ScheduleModule, SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';

import {
  AVISOS_PERSONAL,
  type AvisosPersonalPort,
} from '../../../notificaciones/application/ports/avisos-personal.port';
import { REGISTRO_TAREAS } from '../../../sistema/application/ports/registro-tareas.port';
import type { RegistroTareasPort } from '../../../sistema/application/ports/registro-tareas.port';
import { EnviarRecordatoriosCuotasUseCase } from '../../application/use-cases/enviar-recordatorios-cuotas.use-case';
import { RecordatorioCuotasTask } from './recordatorio-cuotas.task';

const RESULTADO = { fechaObjetivo: '2026-12-15', enviados: 2, omitidos: 1, duracionMs: 12 };

function crear(ejecutar: jest.Mock, notificar = jest.fn().mockResolvedValue(1)) {
  const logger = { setContext: jest.fn(), info: jest.fn(), error: jest.fn() };
  const registro = { registrar: jest.fn().mockResolvedValue(undefined) };
  const avisos = { notificar } as unknown as AvisosPersonalPort;
  const tarea = new RecordatorioCuotasTask(
    { ejecutar } as unknown as EnviarRecordatoriosCuotasUseCase,
    avisos,
    registro as unknown as RegistroTareasPort,
    logger as unknown as PinoLogger,
  );
  return { tarea, logger, registro, notificar };
}

describe('RecordatorioCuotasTask (HU-40 y HU-79)', () => {
  it('registra la ejecución con enviados, omitidos y la duración', async () => {
    const { tarea, registro, logger } = crear(jest.fn().mockResolvedValue(RESULTADO));

    await tarea.ejecutar();

    expect(registro.registrar).toHaveBeenCalledWith('recordatorio-cuotas', {
      estado: 'OK',
      detalle: '2 enviados, 1 omitidos',
      duracionMs: 12,
    });
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ tarea: 'recordatorio-cuotas', enviados: 2, omitidos: 1 }),
      expect.any(String),
    );
  });

  it('avisa a los ADMIN con el resumen de cuotas que vencen ese día', async () => {
    const { tarea, notificar } = crear(jest.fn().mockResolvedValue(RESULTADO));

    await tarea.ejecutar();

    expect(notificar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'cuotas-por-vencer',
        clave: '2026-12-15',
        enlace: '/cartera',
      }),
    );
  });

  it('no avisa cuando no hay cuotas que venzan ese día', async () => {
    const { tarea, notificar } = crear(
      jest.fn().mockResolvedValue({ ...RESULTADO, enviados: 0, omitidos: 0 }),
    );

    await tarea.ejecutar();

    expect(notificar).not.toHaveBeenCalled();
  });

  it('un fallo no tumba el worker y queda registrado como ERROR', async () => {
    const { tarea, registro, logger } = crear(
      jest.fn().mockRejectedValue(new Error('Redis caído')),
    );

    await expect(tarea.ejecutar()).resolves.toBeUndefined();

    expect(registro.registrar).toHaveBeenCalledWith('recordatorio-cuotas', {
      estado: 'ERROR',
      detalle: 'Redis caído',
      duracionMs: null,
    });
    expect(logger.error).toHaveBeenCalled();
  });

  it('se programa a las 08:00 de America/Guayaquil', async () => {
    const modulo = await Test.createTestingModule({
      imports: [ScheduleModule.forRoot()],
      providers: [
        RecordatorioCuotasTask,
        { provide: EnviarRecordatoriosCuotasUseCase, useValue: { ejecutar: jest.fn() } },
        { provide: AVISOS_PERSONAL, useValue: { notificar: jest.fn() } },
        { provide: REGISTRO_TAREAS, useValue: { registrar: jest.fn() } },
        { provide: PinoLogger, useValue: { setContext: jest.fn() } },
      ],
    }).compile();
    await modulo.init();

    const trabajo = modulo.get(SchedulerRegistry).getCronJob('recordatorio-cuotas');
    expect(trabajo.cronTime.source).toBe('0 8 * * *');
    expect(trabajo.cronTime.timeZone).toBe('America/Guayaquil');
    await modulo.close();
  });
});
