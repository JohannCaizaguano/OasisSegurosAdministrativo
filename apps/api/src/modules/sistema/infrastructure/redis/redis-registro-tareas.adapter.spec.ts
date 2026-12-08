import type Redis from 'ioredis';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { TAREAS_SISTEMA } from '../../domain/tareas';
import { RedisRegistroTareasAdapter } from './redis-registro-tareas.adapter';

const AHORA = new Date('2026-12-07T15:00:00.000Z');

function crear(valores: (string | null)[] = []) {
  const redis = {
    set: jest.fn().mockResolvedValue('OK'),
    mget: jest.fn().mockResolvedValue(valores),
    rpush: jest.fn().mockResolvedValue(1),
    lpop: jest.fn(),
    get: jest.fn(),
  } as unknown as Redis;
  const clock: ClockPort = { ahora: () => AHORA };
  const logger = { setContext: jest.fn(), warn: jest.fn() };
  return {
    adaptador: new RedisRegistroTareasAdapter(redis, clock, logger as never),
    redis,
    logger,
  };
}

describe('RedisRegistroTareasAdapter (HU-56)', () => {
  it('guarda la última ejecución de la tarea con su fecha en UTC', async () => {
    const { adaptador, redis } = crear();

    await adaptador.registrar('vencimiento-cuotas', {
      estado: 'OK',
      detalle: '2 cuotas',
      duracionMs: 7,
    });

    expect(redis.set).toHaveBeenCalledWith(
      'sistema:tarea:vencimiento-cuotas',
      JSON.stringify({
        estado: 'OK',
        detalle: '2 cuotas',
        duracionMs: 7,
        ejecutadaEn: AHORA.toISOString(),
      }),
    );
  });

  it('lee solo las tareas del catálogo, sin recorrer toda la base de Redis', async () => {
    const { adaptador, redis } = crear([
      JSON.stringify({
        estado: 'OK',
        detalle: null,
        duracionMs: 3,
        ejecutadaEn: AHORA.toISOString(),
      }),
      null,
      null,
      null,
      null,
    ]);

    const ultimas = await adaptador.leerUltimas();

    expect(redis.mget).toHaveBeenCalledWith(
      TAREAS_SISTEMA.map((tarea) => `sistema:tarea:${tarea.nombre}`),
    );
    expect(ultimas['vencimiento-cuotas']).toMatchObject({ estado: 'OK', duracionMs: 3 });
    expect(ultimas['recordatorio-cuotas']).toBeUndefined();
  });

  it('encola la solicitud de ejecución y la entrega de una en una', async () => {
    const { adaptador, redis } = crear();
    (redis.lpop as jest.Mock)
      .mockResolvedValueOnce('vencimiento-cuotas')
      .mockResolvedValueOnce('barrido-pendientes')
      .mockResolvedValueOnce(null);

    await adaptador.solicitarEjecucion('vencimiento-cuotas');
    const solicitadas = await adaptador.tomarSolicitudes(10);

    expect(redis.rpush).toHaveBeenCalledWith('sistema:tareas:solicitadas', 'vencimiento-cuotas');
    expect(solicitadas).toEqual(['vencimiento-cuotas', 'barrido-pendientes']);
  });

  it('publica el latido del worker con TTL y lo lee', async () => {
    const { adaptador, redis } = crear();
    (redis.get as jest.Mock).mockResolvedValue(AHORA.toISOString());

    await adaptador.registrarLatido();
    await expect(adaptador.leerLatido()).resolves.toBe(AHORA.toISOString());

    expect(redis.set).toHaveBeenCalledWith('sistema:worker:latido', AHORA.toISOString(), 'EX', 90);
  });

  it('un fallo de Redis al anotar la ejecución no rompe la tarea', async () => {
    const { adaptador, redis, logger } = crear();
    (redis.set as jest.Mock).mockRejectedValue(new Error('Redis caído'));

    await expect(
      adaptador.registrar('vencimiento-cuotas', { estado: 'OK', detalle: null, duracionMs: 1 }),
    ).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });

  it('descarta las entradas corruptas de Redis en lugar de romper el panel', async () => {
    const { adaptador } = crear([
      'no es json',
      JSON.stringify({ estado: 'RARO' }),
      null,
      null,
      null,
    ]);

    const ultimas = await adaptador.leerUltimas();

    expect(ultimas).toEqual({});
  });
});

/**
 * Redis caído con `maxRetriesPerRequest: null`: cada comando queda encolado sin responder.
 * `conTiempoLimite` debe cortar a los 2 s para que ni el panel ni el worker se bloqueen.
 */
describe('RedisRegistroTareasAdapter — Redis colgado (C-1)', () => {
  function crearColgado() {
    const nunca = () => new Promise<never>(() => undefined);
    const redis = {
      set: nunca,
      mget: nunca,
      rpush: nunca,
      lpop: nunca,
      get: nunca,
    } as unknown as Redis;
    const clock: ClockPort = { ahora: () => AHORA };
    const logger = { setContext: jest.fn(), warn: jest.fn() };
    return { adaptador: new RedisRegistroTareasAdapter(redis, clock, logger as never), logger };
  }

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function vence(operacion: Promise<unknown>): Promise<unknown> {
    const expectativa = expect(operacion).rejects.toThrow('Redis no respondió en 2000 ms');
    jest.advanceTimersByTime(2_000);
    return expectativa;
  }

  it('leerUltimas deja de esperar a Redis', async () => {
    await vence(crearColgado().adaptador.leerUltimas());
  });

  it('solicitarEjecucion deja de esperar a Redis', async () => {
    await vence(crearColgado().adaptador.solicitarEjecucion('vencimiento-cuotas'));
  });

  it('tomarSolicitudes deja de esperar a Redis', async () => {
    await vence(crearColgado().adaptador.tomarSolicitudes(10));
  });

  it('registrarLatido y leerLatido dejan de esperar a Redis', async () => {
    const { adaptador } = crearColgado();
    await vence(adaptador.registrarLatido());
    await vence(adaptador.leerLatido());
  });

  it('registrar no bloquea la tarea que acaba de terminar', async () => {
    const { adaptador, logger } = crearColgado();

    const operacion = adaptador.registrar('vencimiento-cuotas', {
      estado: 'OK',
      detalle: null,
      duracionMs: 1,
    });
    jest.advanceTimersByTime(2_000);

    await expect(operacion).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });
});
