import type { PinoLogger } from 'nestjs-pino';

import type { ConfiguracionCadenaPort } from '../../application/ports/configuracion-cadena.port';
import type { ReencolarPendientesUseCase } from '../../application/use-cases/reencolar-pendientes.use-case';
import { BarridoPendientesTask } from './barrido-pendientes.task';

const CADENA: ConfiguracionCadenaPort = {
  chainId: 31337,
  maxFeePerGasGwei: 30,
  explorerBaseUrl: 'http://localhost:8545',
  obtenerContractAddress: () => `0x${'4'.repeat(40)}`,
  contractAddressSiExiste: () => `0x${'4'.repeat(40)}`,
};

function crear(ejecutar: jest.Mock) {
  const logger = { setContext: jest.fn(), info: jest.fn(), error: jest.fn(), warn: jest.fn() };
  const registro = { registrar: jest.fn().mockResolvedValue(undefined) };
  const metricas = { recibosPendientes: { set: jest.fn() } };
  const tarea = new BarridoPendientesTask(
    { ejecutar } as unknown as ReencolarPendientesUseCase,
    metricas as never,
    CADENA,
    registro as never,
    logger as unknown as PinoLogger,
  );
  return { tarea, logger, registro, metricas, ejecutar };
}

describe('BarridoPendientesTask (S4)', () => {
  it('publica la métrica y anota la ejecución con el resultado', async () => {
    const { tarea, registro, metricas } = crear(
      jest.fn().mockResolvedValue({ pendientes: 3, reencolados: 2, anulaciones: 1 }),
    );

    await tarea.barrer();

    expect(metricas.recibosPendientes.set).toHaveBeenCalledWith({ red: '31337' }, 3);
    expect(registro.registrar).toHaveBeenCalledWith('barrido-pendientes', {
      estado: 'OK',
      detalle: '2 reencolados, 1 anulaciones',
      duracionMs: null,
    });
  });

  it('un fallo queda registrado como ERROR y no lanza', async () => {
    const { tarea, registro } = crear(jest.fn().mockRejectedValue(new Error('cola caída')));

    await expect(tarea.barrer()).resolves.toBeUndefined();

    expect(registro.registrar).toHaveBeenCalledWith('barrido-pendientes', {
      estado: 'ERROR',
      detalle: 'cola caída',
      duracionMs: null,
    });
  });

  it('si el registro en Redis se cuelga, el barrido sale de enCurso a los 2 s (C-1)', async () => {
    jest.useFakeTimers();
    try {
      /** El temporizador se arma después de los primeros `await`: alterna microtareas y reloj. */
      async function vencer(): Promise<void> {
        for (let intento = 0; intento < 5; intento += 1) {
          await Promise.resolve();
          jest.advanceTimersByTime(2_000);
        }
      }

      const ejecutar = jest
        .fn()
        .mockResolvedValue({ pendientes: 0, reencolados: 0, anulaciones: 0 });
      const { tarea, registro } = crear(ejecutar);
      (registro.registrar as jest.Mock).mockReturnValue(new Promise<never>(() => undefined));

      const primerBarrido = tarea.barrer();
      await vencer();
      await expect(primerBarrido).resolves.toBeUndefined();

      // Con `enCurso` liberado, el siguiente intervalo vuelve a barrer.
      const segundoBarrido = tarea.barrer();
      await vencer();
      await expect(segundoBarrido).resolves.toBeUndefined();
      expect(ejecutar).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});
