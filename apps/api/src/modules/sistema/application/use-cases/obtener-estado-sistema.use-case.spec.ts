import { estadoSistemaRespuestaSchema, type EstadoServicio } from '@oasis/shared';

import type { ComprobadorServiciosPort } from '../ports/comprobador-servicios.port';
import type { RegistroTareasPort } from '../ports/registro-tareas.port';
import { ObtenerEstadoSistemaUseCase } from './obtener-estado-sistema.use-case';

const SERVICIOS: EstadoServicio[] = [
  { nombre: 'API', estado: 'OK', latenciaMs: 0, detalle: null },
  { nombre: 'Red', estado: 'DEGRADADO', latenciaMs: null, detalle: 'RPC no responde' },
];

const AHORA = '2026-12-07T15:00:00.000Z';

function crear(ultimas: Record<string, unknown> = {}) {
  const comprobador: ComprobadorServiciosPort = {
    comprobar: jest.fn().mockResolvedValue(SERVICIOS),
  };
  const registro = {
    leerUltimas: jest.fn().mockResolvedValue(ultimas),
  } as unknown as RegistroTareasPort;
  return { caso: new ObtenerEstadoSistemaUseCase(comprobador, registro), comprobador, registro };
}

describe('ObtenerEstadoSistemaUseCase (HU-56)', () => {
  it('devuelve los servicios y el catálogo de tareas con su última ejecución', async () => {
    const { caso } = crear({
      'vencimiento-cuotas': {
        ejecutadaEn: AHORA,
        estado: 'OK',
        detalle: '2 cuotas',
        duracionMs: 7,
      },
    });

    const estado = await caso.ejecutar();

    expect(estado.servicios).toEqual(SERVICIOS);
    expect(estado.tareas).toHaveLength(5);
    expect(estado.tareas.find((tarea) => tarea.nombre === 'vencimiento-cuotas')).toMatchObject({
      horario: '5 0 * * *',
      ultimaEjecucionEn: AHORA,
      estado: 'OK',
      detalle: '2 cuotas',
    });
    expect(estado.tareas.find((tarea) => tarea.nombre === 'recordatorio-cuotas')).toMatchObject({
      ultimaEjecucionEn: null,
      estado: 'SIN_EJECUCION',
    });
    expect(estadoSistemaRespuestaSchema.safeParse(estado).success).toBe(true);
  });

  it('si Redis no devuelve las tareas, el estado sigue respondiendo sin romper el panel', async () => {
    const comprobador: ComprobadorServiciosPort = {
      comprobar: jest.fn().mockResolvedValue(SERVICIOS),
    };
    const registry = {
      leerUltimas: jest.fn().mockRejectedValue(new Error('Redis caído')),
    } as unknown as RegistroTareasPort;
    const caso = new ObtenerEstadoSistemaUseCase(comprobador, registry);

    const estado = await caso.ejecutar();

    expect(estado.tareas).toHaveLength(5);
    expect(estado.tareas.every((tarea) => tarea.estado === 'SIN_EJECUCION')).toBe(true);
  });

  it('si Redis se cuelga, el panel degrada las tareas a SIN_EJECUCION a los 2 s (C-1)', async () => {
    jest.useFakeTimers();
    try {
      const comprobador: ComprobadorServiciosPort = {
        comprobar: jest.fn().mockResolvedValue(SERVICIOS),
      };
      const registry = {
        leerUltimas: jest.fn(() => new Promise<never>(() => undefined)),
      } as unknown as RegistroTareasPort;
      const caso = new ObtenerEstadoSistemaUseCase(comprobador, registry);

      const operacion = caso.ejecutar();
      jest.advanceTimersByTime(2_000);
      const estado = await operacion;

      expect(estado.tareas).toHaveLength(5);
      expect(estado.tareas.every((tarea) => tarea.estado === 'SIN_EJECUCION')).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('mapea el catálogo con ejecutable y motivoNoEjecutable del contrato nuevo', async () => {
    const { caso } = crear();

    const estado = await caso.ejecutar();

    expect(estado.tareas.find((tarea) => tarea.nombre === 'vencimiento-cuotas')).toMatchObject({
      ejecutable: true,
      motivoNoEjecutable: null,
    });
    expect(estado.tareas.find((tarea) => tarea.nombre === 'recordatorio-cuotas')).toMatchObject({
      ejecutable: false,
      motivoNoEjecutable: expect.any(String),
    });
  });
});
