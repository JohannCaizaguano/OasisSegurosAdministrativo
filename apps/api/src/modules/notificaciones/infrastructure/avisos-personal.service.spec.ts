import type Redis from 'ioredis';
import type { PinoLogger } from 'nestjs-pino';

import type { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import type { ColaNotificacionesPort } from '../application/ports/cola-notificaciones.port';
import { AvisosPersonalService } from './avisos-personal.service';

describe('AvisosPersonalService (HU-79)', () => {
  function crearSujeto(admins: { email: string }[], redisSetResult: 'OK' | null = 'OK') {
    const prisma = {
      usuario: {
        findMany: jest.fn().mockResolvedValue(admins),
      },
    } as unknown as PrismaService;
    const redis = {
      set: jest.fn().mockResolvedValue(redisSetResult),
      del: jest.fn().mockResolvedValue(1),
    } as unknown as Redis;
    const cola: ColaNotificacionesPort = {
      encolar: jest.fn().mockResolvedValue(undefined),
    };
    const logger = {
      setContext: jest.fn(),
      warn: jest.fn(),
    } as unknown as PinoLogger;
    const servicio = new AvisosPersonalService(prisma, redis, cola, logger);
    return { servicio, prisma, redis, cola, logger };
  }

  it('encola aviso a cada ADMIN activo y aplica cooldown de 6 horas en Redis', async () => {
    const { servicio, redis, cola } = crearSujeto([
      { email: 'admin1@oasis.com' },
      { email: 'admin2@oasis.com' },
    ]);

    const enviados = await servicio.notificar({
      tipo: 'saldo-bajo',
      clave: 'operadora',
      asunto: 'Saldo bajo',
      titulo: 'Saldo bajo en operadora',
      mensaje: 'Recargar POL',
      enlace: '/sistema',
    });

    expect(redis.set).toHaveBeenCalledWith(
      'aviso-personal:saldo-bajo:operadora',
      '1',
      'EX',
      21_600,
      'NX',
    );
    expect(cola.encolar).toHaveBeenCalledTimes(2);
    expect(enviados).toBe(2);
  });

  it('no encola nada si el cooldown sigue activo en Redis', async () => {
    const { servicio, cola } = crearSujeto([{ email: 'admin1@oasis.com' }], null);

    const enviados = await servicio.notificar({
      tipo: 'recibo-fallido',
      clave: 'rec-1',
      asunto: 'Recibo fallido',
      titulo: 'Anclaje fallido',
      mensaje: 'Error RPC',
    });

    expect(cola.encolar).not.toHaveBeenCalled();
    expect(enviados).toBe(0);
  });

  it('si el encolado falla, libera el cooldown y registra el error para poder reintentar', async () => {
    const { servicio, redis, cola, logger } = crearSujeto([{ email: 'admin1@oasis.com' }]);
    (cola.encolar as jest.Mock).mockRejectedValue(new Error('La cola no responde'));

    const enviados = await servicio.notificar({
      tipo: 'saldo-bajo',
      clave: 'operadora',
      asunto: 'Saldo bajo',
      titulo: 'Saldo bajo en operadora',
      mensaje: 'Recargar POL',
      enlace: '/sistema',
    });

    expect(redis.del).toHaveBeenCalledWith('aviso-personal:saldo-bajo:operadora');
    expect(enviados).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ clave: 'operadora', err: expect.any(Error) }),
      expect.stringContaining('No se pudo encolar'),
    );
  });

  it('si Redis no concede el cooldown, no libera una clave que no reservó', async () => {
    const { servicio, redis } = crearSujeto([{ email: 'admin1@oasis.com' }], null);

    await servicio.notificar({
      tipo: 'recibo-fallido',
      clave: 'rec-1',
      asunto: 'Recibo fallido',
      titulo: 'Anclaje fallido',
      mensaje: 'Error RPC',
    });

    expect(redis.del).not.toHaveBeenCalled();
  });

  it('si Redis se cuelga, el aviso se corta a los 2 s y no bloquea el worker (C-1)', async () => {
    jest.useFakeTimers();
    try {
      const nunca = () => new Promise<never>(() => undefined);
      const servicio = new AvisosPersonalService(
        { usuario: { findMany: jest.fn().mockResolvedValue([]) } } as unknown as PrismaService,
        { set: nunca } as unknown as Redis,
        { encolar: jest.fn() } as unknown as ColaNotificacionesPort,
        { setContext: jest.fn(), warn: jest.fn() } as unknown as PinoLogger,
      );

      const operacion = servicio.notificar({
        tipo: 'saldo-bajo',
        clave: 'operadora',
        asunto: 'Saldo bajo',
        titulo: 'Saldo bajo',
        mensaje: 'Recargar POL',
      });
      jest.advanceTimersByTime(2_000);

      await expect(operacion).resolves.toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
