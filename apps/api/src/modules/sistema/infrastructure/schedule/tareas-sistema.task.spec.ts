import type { PinoLogger } from 'nestjs-pino';

import type { BarridoPendientesTask } from '../../../recibos/infrastructure/queue/barrido-pendientes.task';
import type { SaldoOperadoraTask } from '../../../recibos/infrastructure/blockchain/saldo-operadora.task';
import type { RecordatorioCuotasTask } from '../../../polizas/infrastructure/schedule/recordatorio-cuotas.task';
import type { VencimientoCuotasTask } from '../../../polizas/infrastructure/schedule/vencimiento-cuotas.task';
import type { VencimientoPolizasTask } from '../../../polizas/infrastructure/schedule/vencimiento-polizas.task';
import type { RegistroTareasPort } from '../../application/ports/registro-tareas.port';
import { TareasSistemaTask } from './tareas-sistema.task';

function crear(solicitudes: string[]) {
  const registro = {
    tomarSolicitudes: jest.fn().mockResolvedValue(solicitudes),
    registrarLatido: jest.fn().mockResolvedValue(undefined),
  };
  const logger = { setContext: jest.fn(), warn: jest.fn(), info: jest.fn() };
  const cuotas = { marcar: jest.fn().mockResolvedValue(undefined) };
  const polizas = { marcar: jest.fn().mockResolvedValue(undefined) };
  const barrido = { barrer: jest.fn().mockResolvedValue(undefined) };
  const saldo = { actualizar: jest.fn().mockResolvedValue(undefined) };
  const recordatorios = { ejecutar: jest.fn().mockResolvedValue(undefined) };
  const tarea = new TareasSistemaTask(
    cuotas as unknown as VencimientoCuotasTask,
    polizas as unknown as VencimientoPolizasTask,
    barrido as unknown as BarridoPendientesTask,
    saldo as unknown as SaldoOperadoraTask,
    recordatorios as unknown as RecordatorioCuotasTask,
    registro as unknown as RegistroTareasPort,
    logger as unknown as PinoLogger,
  );
  return { tarea, registro, logger, cuotas, polizas, barrido, saldo, recordatorios };
}

describe('TareasSistemaTask (HU-56)', () => {
  it('ejecuta la tarea pedida desde el panel', async () => {
    const { tarea, cuotas } = crear(['vencimiento-cuotas']);

    await tarea.procesar();

    expect(cuotas.marcar).toHaveBeenCalled();
  });

  it('ignora un nombre desconocido y sigue con la siguiente solicitud', async () => {
    const { tarea, logger, barrido } = crear(['desconocida', 'barrido-pendientes']);

    await tarea.procesar();

    expect(logger.warn).toHaveBeenCalled();
    expect(barrido.barrer).toHaveBeenCalled();
  });

  it('no ejecuta una tarea con ejecutable false aunque llegue por la cola (m11)', async () => {
    const { tarea, logger, recordatorios } = crear(['recordatorio-cuotas']);

    await tarea.procesar();

    expect(recordatorios.ejecutar).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      { tarea: 'recordatorio-cuotas' },
      expect.stringContaining('no ejecutable'),
    );
  });

  it('publica el latido del worker', async () => {
    const { tarea, registro } = crear([]);

    await tarea.latir();

    expect(registro.registrarLatido).toHaveBeenCalled();
  });

  it('si Redis falla al leer o al latir, no tumba el worker', async () => {
    const { tarea, registro } = crear([]);
    (registro.tomarSolicitudes as jest.Mock).mockRejectedValue(new Error('Redis caído'));
    (registro.registrarLatido as jest.Mock).mockRejectedValue(new Error('Redis caído'));

    await expect(tarea.procesar()).resolves.toBeUndefined();
    await expect(tarea.latir()).resolves.toBeUndefined();
  });

  it('si Redis se cuelga al leer o al latir, el worker sigue a los 2 s (C-1)', async () => {
    jest.useFakeTimers();
    try {
      const { tarea, registro, cuotas } = crear([]);
      const nunca = () => new Promise<never>(() => undefined);
      (registro.tomarSolicitudes as jest.Mock).mockImplementation(nunca);
      (registro.registrarLatido as jest.Mock).mockImplementation(nunca);

      const procesar = tarea.procesar();
      jest.advanceTimersByTime(2_000);
      await expect(procesar).resolves.toBeUndefined();

      const latir = tarea.latir();
      jest.advanceTimersByTime(2_000);
      await expect(latir).resolves.toBeUndefined();

      expect(cuotas.marcar).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
