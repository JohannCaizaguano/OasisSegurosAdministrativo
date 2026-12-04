import { describe, expect, it } from 'vitest';

import { urgenciaAtraso } from './atraso';

describe('urgenciaAtraso (intensidad del atraso en la cartera)', () => {
  it('sin atraso no hay urgencia', () => {
    expect(urgenciaAtraso(0)).toBeNull();
  });

  it('de 1 a 30 días es un aviso', () => {
    expect(urgenciaAtraso(1)).toMatchObject({ tono: 'aviso', texto: '1 día' });
    expect(urgenciaAtraso(30)).toMatchObject({ tono: 'aviso', texto: '30 días' });
  });

  it('más de 30 días es un error', () => {
    expect(urgenciaAtraso(31)).toMatchObject({ tono: 'error', texto: '31 días' });
  });

  it('la intensidad crece con el atraso y se satura a los 90 días', () => {
    expect(urgenciaAtraso(9)?.intensidad).toBeCloseTo(0.1);
    expect(urgenciaAtraso(45)?.intensidad).toBeCloseTo(0.5);
    expect(urgenciaAtraso(200)?.intensidad).toBe(1);
  });
});
