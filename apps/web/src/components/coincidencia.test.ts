import { describe, expect, it } from 'vitest';

import { partirCoincidencia } from './coincidencia';

describe('partirCoincidencia', () => {
  it('separa la parte que coincide sin importar mayúsculas', () => {
    expect(partirCoincidencia('María Fernanda Cabrera', 'fer')).toEqual([
      { texto: 'María ', coincide: false },
      { texto: 'Fer', coincide: true },
      { texto: 'nanda Cabrera', coincide: false },
    ]);
  });

  it('ignora las tildes al comparar pero conserva el texto original', () => {
    expect(partirCoincidencia('Benítez', 'nitez')).toEqual([
      { texto: 'Be', coincide: false },
      { texto: 'nítez', coincide: true },
    ]);
  });

  it('sin coincidencia o sin búsqueda devuelve el texto entero', () => {
    expect(partirCoincidencia('Ana', 'zz')).toEqual([{ texto: 'Ana', coincide: false }]);
    expect(partirCoincidencia('Ana', '  ')).toEqual([{ texto: 'Ana', coincide: false }]);
  });
});
