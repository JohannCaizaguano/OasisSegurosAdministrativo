import { describe, expect, it } from 'vitest';

import { haceTiempo } from './hace-tiempo';

describe('haceTiempo', () => {
  const hoy = '2026-11-30';

  it('cuenta días de calendario de Guayaquil', () => {
    expect(haceTiempo('2026-11-30T20:00:00.000Z', hoy)).toBe('hoy');
    // 03:00 UTC del 30 son las 22:00 del 29 en Guayaquil.
    expect(haceTiempo('2026-11-30T03:00:00.000Z', hoy)).toBe('ayer');
    expect(haceTiempo('2026-11-25T12:00:00.000Z', hoy)).toBe('hace 5 días');
  });

  it('desde 30 días habla en meses y desde 365 en años', () => {
    expect(haceTiempo('2026-10-30T12:00:00.000Z', hoy)).toBe('hace 1 mes');
    expect(haceTiempo('2026-06-01T12:00:00.000Z', hoy)).toBe('hace 6 meses');
    expect(haceTiempo('2024-11-01T12:00:00.000Z', hoy)).toBe('hace 2 años');
  });
});
