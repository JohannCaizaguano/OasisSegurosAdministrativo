import { describe, expect, it } from 'vitest';

import { evaluarContrasena } from './fuerza-contrasena';

function cumplidos(valor: string) {
  return evaluarContrasena(valor)
    .requisitos.filter(({ cumple }) => cumple)
    .map(({ clave }) => clave);
}

describe('evaluarContrasena', () => {
  it('vacía no cumple nada y no tiene nivel', () => {
    const { requisitos, nivel, etiqueta } = evaluarContrasena('');
    expect(requisitos.every(({ cumple }) => !cumple)).toBe(true);
    expect(nivel).toBe(0);
    expect(etiqueta).toBe('Sin escribir');
  });

  it('marca cada requisito por separado', () => {
    expect(cumplidos('abcdefgh')).toEqual(['minimo']);
    expect(cumplidos('abcdefghijkl')).toEqual(['minimo', 'largo']);
    expect(cumplidos('Abcdefgh')).toEqual(['minimo', 'mayusculas']);
    expect(cumplidos('abc1')).toEqual(['numero']);
  });

  it('el nivel crece con los requisitos y el mínimo de 8 es obligatorio para pasar de débil', () => {
    expect(evaluarContrasena('Ab1').nivel).toBe(1);
    expect(evaluarContrasena('Ab1').etiqueta).toBe('Débil');
    expect(evaluarContrasena('abcdefgh').etiqueta).toBe('Débil');
    expect(evaluarContrasena('Abcdefgh').etiqueta).toBe('Aceptable');
    expect(evaluarContrasena('Abcdefgh1').etiqueta).toBe('Buena');
    expect(evaluarContrasena('Abcdefgh1234').nivel).toBe(4);
    expect(evaluarContrasena('Abcdefgh1234').etiqueta).toBe('Fuerte');
  });
});
