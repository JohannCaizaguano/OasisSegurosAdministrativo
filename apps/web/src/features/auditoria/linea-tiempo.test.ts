import type { RegistroBitacora } from '@oasis/shared';
import { describe, expect, it } from 'vitest';

import { agruparPorDia, horaEcuador, presentacionAccion } from './linea-tiempo';

function registro(id: string, creadoEn: string): RegistroBitacora {
  return {
    id,
    usuarioId: '22222222-2222-2222-2222-222222222222',
    usuarioEmail: 'operador@oasis.com',
    accion: 'CREAR',
    entidad: 'Cliente',
    entidadId: null,
    ip: null,
    detalle: null,
    creadoEn,
  };
}

describe('agruparPorDia', () => {
  it('agrupa por el día de Guayaquil y nombra «Hoy» y «Ayer»', () => {
    const grupos = agruparPorDia(
      [
        registro('a', '2026-11-30T15:00:00.000Z'),
        // 02:00 UTC del 30 son las 21:00 del 29 en Guayaquil.
        registro('b', '2026-11-30T02:00:00.000Z'),
        registro('c', '2026-11-29T14:00:00.000Z'),
        registro('d', '2026-11-20T14:00:00.000Z'),
      ],
      '2026-11-30',
    );

    expect(grupos.map(({ titulo, registros }) => [titulo, registros.map(({ id }) => id)])).toEqual([
      ['Hoy', ['a']],
      ['Ayer', ['b', 'c']],
      ['20/11/2026', ['d']],
    ]);
  });

  it('cruza el cambio de mes al calcular «Ayer»', () => {
    const [grupo] = agruparPorDia([registro('a', '2026-11-30T17:00:00.000Z')], '2026-12-01');
    expect(grupo?.titulo).toBe('Ayer');
  });

  it('sin registros no devuelve grupos', () => {
    expect(agruparPorDia([], '2026-11-30')).toEqual([]);
  });
});

describe('horaEcuador', () => {
  it('devuelve solo la hora de Ecuador con segundos', () => {
    expect(horaEcuador('2026-10-01T15:30:00.000Z')).toBe('10:30:00');
  });
});

describe('presentacionAccion', () => {
  it('traduce la acción y le da un tono', () => {
    expect(presentacionAccion('RECHAZAR')).toMatchObject({ texto: 'Rechazo', tono: 'error' });
    expect(presentacionAccion('VALIDAR')).toMatchObject({ texto: 'Validación', tono: 'exito' });
    expect(presentacionAccion('EJECUTAR')).toMatchObject({ texto: 'Ejecución', tono: 'proceso' });
  });

  it('una acción desconocida se muestra tal cual, en tono neutro', () => {
    expect(presentacionAccion('PURGAR')).toMatchObject({ texto: 'PURGAR', tono: 'neutro' });
  });
});
