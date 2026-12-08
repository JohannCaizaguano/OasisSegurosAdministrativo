import type Redis from 'ioredis';
import type { PinoLogger } from 'nestjs-pino';

import { RedisAlmacenSesionesAdapter } from './redis-almacen-sesiones.adapter';

/**
 * Redis caído con `maxRetriesPerRequest: null`: todo comando queda encolado sin
 * responder. Con los temporizadores falsos, `conTiempoLimite` debe cortar a los 2 s.
 */
function crearRedisColgado(): Redis {
  const nunca = () => new Promise<never>(() => undefined);
  return {
    set: nunca,
    eval: nunca,
    del: nunca,
    expire: nunca,
    scanStream: () => ({
      [Symbol.asyncIterator]: () => ({ next: nunca }),
    }),
  } as unknown as Redis;
}

describe('RedisAlmacenSesionesAdapter — fallo cerrado (D9)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  /** Debe rechazar con ErrorDependenciaExterna (502) en cuanto vencen los 2 s. */
  function fallaCerrado(operacion: Promise<unknown>): Promise<unknown> {
    const expectativa = expect(operacion).rejects.toMatchObject({
      codigo: 'DEPENDENCIA_EXTERNA',
    });
    jest.advanceTimersByTime(2_000);
    return expectativa;
  }

  const logger = { setContext: jest.fn(), error: jest.fn() };

  function adaptador() {
    return new RedisAlmacenSesionesAdapter(crearRedisColgado(), logger as unknown as PinoLogger);
  }

  it('abrir falla cerrado si Redis no responde', async () => {
    await fallaCerrado(adaptador().abrir('usuario-1', 'sid-1', 'jti-1'));
  });

  it('rotar falla cerrado si Redis no responde', async () => {
    await fallaCerrado(adaptador().rotar('usuario-1', 'sid-1', 'jti-1', 'jti-2'));
  });

  it('cerrar falla cerrado si Redis no responde', async () => {
    await fallaCerrado(adaptador().cerrar('usuario-1', 'sid-1'));
  });

  it('cerrarDemas falla cerrado si Redis no responde', async () => {
    await fallaCerrado(adaptador().cerrarDemas('usuario-1', 'sid-1'));
  });

  it('registra la causa del fallo, que el 502 no expone', async () => {
    logger.error.mockClear();
    await fallaCerrado(adaptador().tocar('usuario-1', 'sid-1'));
    expect(logger.error).toHaveBeenCalledWith(
      { err: expect.objectContaining({ message: 'Redis no respondió en 2000 ms' }) },
      expect.any(String),
    );
  });
});

describe('RedisAlmacenSesionesAdapter — cerrarTodas (D8)', () => {
  const logger = { setContext: jest.fn(), error: jest.fn() };

  function crearRedisConSesiones(llaves: string[]) {
    const del = jest.fn().mockResolvedValue(llaves.length);
    const scanStream = jest.fn(() => ({
      [Symbol.asyncIterator]: () => {
        let pendiente = true;
        return {
          next: () => {
            if (pendiente) {
              pendiente = false;
              return Promise.resolve({ done: false as const, value: llaves });
            }
            return Promise.resolve({ done: true as const, value: undefined });
          },
        };
      },
    }));
    return { redis: { del, scanStream } as unknown as Redis, del, scanStream };
  }

  it('cierra todas las sesiones del usuario y no toca las de otros', async () => {
    const usuarioId = 'usuario-1';
    const llaves = [`sesion:${usuarioId}:sid-1`, `sesion:${usuarioId}:sid-2`];
    const { redis, del, scanStream } = crearRedisConSesiones(llaves);
    const adaptador = new RedisAlmacenSesionesAdapter(redis, logger as unknown as PinoLogger);

    await adaptador.cerrarTodas(usuarioId);

    expect(scanStream).toHaveBeenCalledWith({ match: `sesion:${usuarioId}:*`, count: 100 });
    expect(del).toHaveBeenCalledWith(
      ...llaves,
      `sesion:meta:${usuarioId}:sid-1`,
      `sesion:meta:${usuarioId}:sid-2`,
    );
  });

  it('no falla si el usuario no tiene sesiones', async () => {
    const { redis, del } = crearRedisConSesiones([]);
    const adaptador = new RedisAlmacenSesionesAdapter(redis, logger as unknown as PinoLogger);

    await expect(adaptador.cerrarTodas('usuario-1')).resolves.toBeUndefined();
    expect(del).not.toHaveBeenCalled();
  });

  it('cerrarTodas falla cerrado si Redis no responde', async () => {
    jest.useFakeTimers();
    try {
      const operacion = new RedisAlmacenSesionesAdapter(
        crearRedisColgado(),
        logger as unknown as PinoLogger,
      ).cerrarTodas('usuario-1');
      const expectativa = expect(operacion).rejects.toMatchObject({
        codigo: 'DEPENDENCIA_EXTERNA',
      });
      jest.advanceTimersByTime(2_000);
      await expectativa;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('RedisAlmacenSesionesAdapter — metadatos y listado (HU-64)', () => {
  const logger = { setContext: jest.fn(), error: jest.fn() };

  it('abrir guarda la sesión y sus metadatos con el mismo TTL', async () => {
    const set = jest.fn().mockResolvedValue('OK');
    const adaptador = new RedisAlmacenSesionesAdapter(
      { set } as unknown as Redis,
      logger as unknown as PinoLogger,
    );

    await adaptador.abrir('u-1', 'sid-1', 'jti-1', {
      ipRed: '190.10.20.0/24',
      dispositivo: 'Chrome en Linux',
    });

    expect(set).toHaveBeenCalledWith('sesion:u-1:sid-1', 'jti-1', 'EX', expect.any(Number));
    expect(set).toHaveBeenCalledWith(
      'sesion:meta:u-1:sid-1',
      expect.stringContaining('"ipRed":"190.10.20.0/24"'),
      'EX',
      expect.any(Number),
    );
  });

  it('listar devuelve las sesiones activas con sus metadatos ordenadas por última actividad desc', async () => {
    const llaves = ['sesion:u-1:sid-1', 'sesion:u-1:sid-2'];
    const mget = jest.fn().mockResolvedValue([
      JSON.stringify({
        ipRed: '190.10.20.0/24',
        dispositivo: 'Chrome',
        creadaEn: '2026-12-07T08:00:00.000Z',
        ultimaActividadEn: '2026-12-07T09:00:00.000Z',
      }),
      JSON.stringify({
        ipRed: '190.10.21.0/24',
        dispositivo: 'Firefox',
        creadaEn: '2026-12-07T10:00:00.000Z',
        ultimaActividadEn: '2026-12-07T11:00:00.000Z',
      }),
    ]);
    const scanStream = jest.fn(() => ({
      [Symbol.asyncIterator]: () => {
        let pendiente = true;
        return {
          next: () => {
            if (pendiente) {
              pendiente = false;
              return Promise.resolve({ done: false as const, value: llaves });
            }
            return Promise.resolve({ done: true as const, value: undefined });
          },
        };
      },
    }));
    const adaptador = new RedisAlmacenSesionesAdapter(
      { scanStream, mget } as unknown as Redis,
      logger as unknown as PinoLogger,
    );

    const sesiones = await adaptador.listar('u-1');

    expect(mget).toHaveBeenCalledWith('sesion:meta:u-1:sid-1', 'sesion:meta:u-1:sid-2');
    expect(sesiones.map((s) => s.sid)).toEqual(['sid-2', 'sid-1']);
    expect(sesiones[0]?.dispositivo).toBe('Firefox');
  });

  it('cerrar borra la llave de sesión y sus metadatos', async () => {
    const del = jest.fn().mockResolvedValue(2);
    const adaptador = new RedisAlmacenSesionesAdapter(
      { del } as unknown as Redis,
      logger as unknown as PinoLogger,
    );

    await adaptador.cerrar('u-1', 'sid-1');

    expect(del).toHaveBeenCalledWith('sesion:u-1:sid-1', 'sesion:meta:u-1:sid-1');
  });
});
