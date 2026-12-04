import { describe, expect, it } from 'vitest';

import { evaluarContrasena, requisitosPendientes } from './fuerza-contrasena';

function cumplidos(valor: string) {
  return evaluarContrasena(valor)
    .requisitos.filter(({ cumple }) => cumple)
    .map(({ clave }) => clave);
}

describe('evaluarContrasena', () => {
  it('vacía no cumple ningún requisito y no tiene nivel', () => {
    const { requisitos, nivel, etiqueta } = evaluarContrasena('');
    expect(requisitos.every(({ cumple }) => !cumple)).toBe(true);
    expect(nivel).toBe(0);
    expect(etiqueta).toBe('Sin escribir');
  });

  it('marca por separado los tres requisitos obligatorios de DESIGN.md', () => {
    expect(cumplidos('abcdefgh')).toEqual([]);
    expect(cumplidos('abcdefghijkl')).toEqual(['largo']);
    expect(cumplidos('Abcdefghijkl')).toEqual(['largo', 'mayusculas']);
    expect(cumplidos('Abcdefghij12')).toEqual(['largo', 'mayusculas', 'numero']);
    expect(cumplidos('abc1')).toEqual(['numero']);
  });

  it('con 8 caracteres ya no se cumple nada por el largo', () => {
    expect(requisitosPendientes('Abcdef1').map(({ clave }) => clave)).toEqual(['largo']);
    expect(requisitosPendientes('Abcdefghij12')).toEqual([]);
  });

  it('el nivel sube con los requisitos y con la longitud', () => {
    expect(evaluarContrasena('Ab1').etiqueta).toBe('Débil');
    expect(evaluarContrasena('abcdefgh').etiqueta).toBe('Débil');
    expect(evaluarContrasena('Abcdefghijkl').etiqueta).toBe('Aceptable');
    expect(evaluarContrasena('Abcdefghij12').etiqueta).toBe('Buena');
    expect(evaluarContrasena('Abcdefghij123456').etiqueta).toBe('Fuerte');
  });
});
