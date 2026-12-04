import { describe, expect, it } from 'vitest';

import { duracionVigencia, transcursoVigencia } from './vigencia';

describe('transcursoVigencia', () => {
  it('da la parte de la vigencia que ya pasó', () => {
    expect(transcursoVigencia('2026-01-01', '2026-01-11', '2026-01-06')).toBeCloseTo(0.5);
  });

  it('queda en 0 antes del inicio y en 1 desde el fin', () => {
    expect(transcursoVigencia('2026-01-01', '2026-12-31', '2025-12-01')).toBe(0);
    expect(transcursoVigencia('2026-01-01', '2026-12-31', '2027-03-01')).toBe(1);
  });

  it('una vigencia sin duración cuenta como cumplida', () => {
    expect(transcursoVigencia('2026-01-01', '2026-01-01', '2026-01-01')).toBe(1);
  });
});

describe('duracionVigencia', () => {
  it('cuenta meses civiles completos y, por debajo de uno, días', () => {
    expect(duracionVigencia('2026-02-01', '2027-02-01')).toBe('12 meses');
    expect(duracionVigencia('2026-01-31', '2026-02-28')).toBe('28 días');
    expect(duracionVigencia('2026-01-15', '2026-02-15')).toBe('1 mes');
  });
});
