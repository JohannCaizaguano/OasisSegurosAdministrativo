import { describe, expect, it } from 'vitest';

import { esperaDesde } from './espera';

// 30/11/2026 a las 10:00 en Guayaquil (UTC−5).
const AHORA = new Date('2026-11-30T15:00:00.000Z');

describe('esperaDesde (cuánto lleva un pago por validar)', () => {
  it('registrado el mismo día de Guayaquil dice «hoy» y no está demorado', () => {
    expect(esperaDesde('2026-11-30T13:00:00.000Z', AHORA)).toEqual({
      dias: 0,
      texto: 'Registrado hoy',
      demorado: false,
    });
  });

  it('cuenta los días por la fecha de Guayaquil, no por la UTC', () => {
    // 01:00 UTC del 30 son las 20:00 del 29 en Guayaquil: fue ayer.
    expect(esperaDesde('2026-11-30T01:00:00.000Z', AHORA)).toMatchObject({
      dias: 1,
      texto: 'Registrado ayer',
    });
  });

  it('hasta 3 días no se marca; desde el cuarto, sí', () => {
    expect(esperaDesde('2026-11-27T15:00:00.000Z', AHORA)).toEqual({
      dias: 3,
      texto: 'Registrado hace 3 días',
      demorado: false,
    });
    expect(esperaDesde('2026-11-26T15:00:00.000Z', AHORA)).toMatchObject({
      dias: 4,
      demorado: true,
    });
  });
});
