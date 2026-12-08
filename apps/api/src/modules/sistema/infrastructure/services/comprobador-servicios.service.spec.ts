import type Redis from 'ioredis';
import type { PublicClient } from 'viem';

import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { RegistroTareasPort } from '../../application/ports/registro-tareas.port';
import { ComprobadorServiciosService } from './comprobador-servicios.service';

const AHORA = new Date('2026-12-07T15:00:00.000Z');

function crear(
  parcial: {
    prisma?: jest.Mock;
    ping?: jest.Mock;
    chainId?: jest.Mock;
    latido?: string | null;
    leerLatido?: jest.Mock;
  } = {},
) {
  const clock: ClockPort = { ahora: () => AHORA };
  const registro = {
    leerLatido: parcial.leerLatido ?? jest.fn().mockResolvedValue(parcial.latido ?? null),
  } as unknown as RegistroTareasPort;
  const servicio = new ComprobadorServiciosService(
    {
      $queryRaw: parcial.prisma ?? jest.fn().mockResolvedValue([{ ok: 1 }]),
    } as unknown as PrismaService,
    { ping: parcial.ping ?? jest.fn().mockResolvedValue('PONG') } as unknown as Redis,
    {
      getChainId: parcial.chainId ?? jest.fn().mockResolvedValue(31337),
    } as unknown as PublicClient,
    registro,
    clock,
  );
  return { servicio };
}

function buscar(
  servicios: Awaited<ReturnType<ComprobadorServiciosService['comprobar']>>,
  nombre: string,
) {
  return servicios.find((servicio) => servicio.nombre === nombre);
}

describe('ComprobadorServiciosService (HU-56)', () => {
  it('con todo en línea reporta OK y la latencia de base, Redis y red', async () => {
    const { servicio } = crear({ latido: AHORA.toISOString() });

    const servicios = await servicio.comprobar();

    expect(servicios.map((item) => item.nombre)).toEqual([
      'API',
      'PostgreSQL',
      'Redis',
      'Worker',
      'Red',
    ]);
    expect(buscar(servicios, 'PostgreSQL')?.estado).toBe('OK');
    expect(buscar(servicios, 'Redis')?.estado).toBe('OK');
    expect(buscar(servicios, 'Worker')?.estado).toBe('OK');
    expect(buscar(servicios, 'Red')?.estado).toBe('OK');
    expect(buscar(servicios, 'PostgreSQL')?.latenciaMs).not.toBeNull();
  });

  it('marca CAIDO la base y Redis cuando no responden', async () => {
    const { servicio } = crear({
      prisma: jest.fn().mockRejectedValue(new Error('sin conexión')),
      ping: jest.fn().mockRejectedValue(new Error('socket cerrado')),
    });

    const servicios = await servicio.comprobar();

    expect(buscar(servicios, 'PostgreSQL')).toMatchObject({
      estado: 'CAIDO',
      detalle: 'sin conexión',
    });
    expect(buscar(servicios, 'Redis')).toMatchObject({ estado: 'CAIDO' });
  });

  it('marca DEGRADADO la red cuando el RPC no responde, sin bloquear', async () => {
    const { servicio } = crear({
      chainId: jest.fn().mockRejectedValue(new Error('RPC no responde')),
      latido: AHORA.toISOString(),
    });

    const servicios = await servicio.comprobar();

    expect(buscar(servicios, 'Red')).toMatchObject({
      estado: 'DEGRADADO',
      detalle: 'RPC no responde',
    });
  });

  it('marca CAIDO el worker sin latido y DEGRADADO si el latido está viejo', async () => {
    const { servicio } = crear({ latido: null });
    const sinLatido = await servicio.comprobar();
    expect(buscar(sinLatido, 'Worker')?.estado).toBe('CAIDO');

    const viejo = new Date(AHORA.getTime() - 5 * 60_000).toISOString();
    const { servicio: servicioViejo } = crear({ latido: viejo });
    const vencido = await servicioViejo.comprobar();
    expect(buscar(vencido, 'Worker')?.estado).toBe('DEGRADADO');
  });

  it('si Redis no responde al leer el latido, el worker queda DEGRADADO', async () => {
    const { servicio } = crear({
      leerLatido: jest.fn().mockRejectedValue(new Error('Redis caído')),
    });

    const servicios = await servicio.comprobar();

    expect(buscar(servicios, 'Worker')?.estado).toBe('DEGRADADO');
  });

  it('mide la latencia del worker con la antigüedad real del latido (m12)', async () => {
    const latido = new Date(AHORA.getTime() - 12_000).toISOString();
    const { servicio } = crear({ latido });

    const servicios = await servicio.comprobar();

    expect(buscar(servicios, 'Worker')).toMatchObject({ estado: 'OK', latenciaMs: 12_000 });
  });

  it('si el latido no se puede medir, deja la latencia en null con detalle claro (m12)', async () => {
    const { servicio } = crear({ latido: 'sin-fecha' });

    const servicios = await servicio.comprobar();

    expect(buscar(servicios, 'Worker')).toMatchObject({
      estado: 'DEGRADADO',
      latenciaMs: null,
    });
    expect(buscar(servicios, 'Worker')?.detalle).toContain('latido');
  });

  it('mide la latencia de la API con el tiempo real de la comprobación (m12)', async () => {
    const { servicio } = crear({ latido: AHORA.toISOString() });
    let instante = 1_000;
    const reloj = jest.spyOn(Date, 'now').mockImplementation(() => {
      instante += 3;
      return instante;
    });

    try {
      const servicios = await servicio.comprobar();

      expect(buscar(servicios, 'API')?.latenciaMs).toBeGreaterThan(0);
    } finally {
      reloj.mockRestore();
    }
  });

  it('si Redis se cuelga al leer el latido, el worker queda DEGRADADO a los 2 s (C-1)', async () => {
    jest.useFakeTimers();
    try {
      const { servicio } = crear({
        leerLatido: jest.fn(() => new Promise<never>(() => undefined)),
      });

      const operacion = servicio.comprobar();
      jest.advanceTimersByTime(2_000);
      const servicios = await operacion;

      expect(buscar(servicios, 'Worker')).toMatchObject({
        estado: 'DEGRADADO',
        latenciaMs: null,
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
