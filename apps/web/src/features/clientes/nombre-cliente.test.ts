import { describe, expect, it } from 'vitest';

import { avatarCliente, inicialesDe, nombreCliente } from './nombre-cliente';

describe('nombreCliente', () => {
  it('usa la razón social cuando el cliente es una sociedad', () => {
    expect(nombreCliente({ razonSocial: 'Transportes Ilaló S.A.' })).toBe('Transportes Ilaló S.A.');
  });

  it('junta nombres y apellidos cuando es una persona', () => {
    expect(nombreCliente({ nombres: 'Ana', apellidos: 'Pérez' })).toBe('Ana Pérez');
  });
});

describe('inicialesDe', () => {
  it('toma la inicial de las dos primeras palabras', () => {
    expect(inicialesDe('Ana Pérez')).toBe('AP');
    expect(inicialesDe('Transportes Ilaló S.A.')).toBe('TI');
  });

  it('ignora los espacios sobrantes', () => {
    expect(inicialesDe('  María   Guaman ')).toBe('MG');
  });

  it('devuelve una sola letra si solo hay una palabra', () => {
    expect(inicialesDe('Prestasalud')).toBe('P');
  });

  it('no inventa letras cuando no hay texto', () => {
    expect(inicialesDe('   ')).toBe('?');
  });
});

describe('avatarCliente', () => {
  it('pinta un círculo con las iniciales de una persona', () => {
    expect(avatarCliente({ nombres: 'Ana', apellidos: 'Pérez' })).toEqual({
      texto: 'AP',
      forma: 'circulo',
    });
  });

  it('pinta un cuadrado con las iniciales de una sociedad y la razón social manda', () => {
    expect(
      avatarCliente({
        nombres: 'Ignorado',
        apellidos: 'También',
        razonSocial: 'Transportes Ilaló S.A.',
      }),
    ).toEqual({ texto: 'TI', forma: 'cuadrado' });
  });
});
