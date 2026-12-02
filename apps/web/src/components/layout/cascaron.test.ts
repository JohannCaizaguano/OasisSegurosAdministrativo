import { describe, expect, it } from 'vitest';

import { destinoActivo } from './estaActivo';
import { fechaCorta } from './fecha-cabecera';
import { migasDeRuta } from './migas-de-ruta';
import { rielContraido } from './preferencia-riel';

describe('fechaCorta', () => {
  it('da el día de Guayaquil con el mes abreviado', () => {
    expect(fechaCorta(new Date('2026-11-30T15:00:00Z'))).toBe('lunes 30 nov');
  });

  it('a las 21:00 de Guayaquil sigue siendo el mismo día aunque en UTC ya sea mañana', () => {
    expect(fechaCorta(new Date('2026-12-01T02:00:00Z'))).toBe('lunes 30 nov');
  });

  it('abrevia septiembre como «sept»', () => {
    expect(fechaCorta(new Date('2026-09-02T15:00:00Z'))).toBe('miércoles 2 sept');
  });
});

describe('rielContraido', () => {
  it('sin preferencia guardada se contrae bajo 1280 px y se expande desde ahí', () => {
    expect(rielContraido(null, false)).toBe(true);
    expect(rielContraido(null, true)).toBe(false);
  });

  it('la elección guardada manda sobre el ancho', () => {
    expect(rielContraido('1', true)).toBe(true);
    expect(rielContraido('0', false)).toBe(false);
  });

  it('un valor desconocido se ignora', () => {
    expect(rielContraido('quizá', true)).toBe(false);
  });
});

describe('migasDeRuta', () => {
  it('una página principal no lleva migas', () => {
    for (const ruta of ['/', '/pagos', '/polizas', '/recibos', '/recibos/verificar', '/admin']) {
      expect(migasDeRuta(ruta), ruta).toBeNull();
    }
  });

  it('el detalle de una póliza vuelve a Pólizas', () => {
    expect(migasDeRuta('/polizas/abc')).toEqual({
      anterior: { a: '/polizas', texto: 'Pólizas' },
      actual: 'Detalle de póliza',
    });
  });

  it('el detalle y la impresión de un recibo vuelven a Recibos', () => {
    expect(migasDeRuta('/recibos/abc')?.actual).toBe('Detalle de recibo');
    expect(migasDeRuta('/recibos/abc/imprimir')?.actual).toBe('Recibo imprimible');
    expect(migasDeRuta('/recibos/abc')?.anterior.a).toBe('/recibos');
  });

  it('una verificación con código vuelve a Verificar recibo', () => {
    expect(migasDeRuta('/recibos/verificar/RC-1')).toEqual({
      anterior: { a: '/recibos/verificar', texto: 'Verificar recibo' },
      actual: 'Resultado',
    });
  });

  it('las páginas del hub vuelven a Admin.', () => {
    expect(migasDeRuta('/bitacora')).toEqual({
      anterior: { a: '/admin', texto: 'Admin.' },
      actual: 'Bitácora',
    });
    expect(migasDeRuta('/aseguradoras')?.actual).toBe('Aseguradoras');
    expect(migasDeRuta('/usuarios')?.actual).toBe('Usuarios');
  });

  it('cambiar la contraseña vuelve al inicio', () => {
    expect(migasDeRuta('/cuenta/contrasena')).toEqual({
      anterior: { a: '/', texto: 'Inicio' },
      actual: 'Cambiar contraseña',
    });
  });
});

describe('destinoActivo', () => {
  it('Recibos no se marca en la verificación, que tiene su ítem', () => {
    expect(destinoActivo('/recibos', '/recibos/abc')).toBe(true);
    expect(destinoActivo('/recibos', '/recibos/verificar')).toBe(false);
    expect(destinoActivo('/recibos/verificar', '/recibos/verificar/RC-1')).toBe(true);
  });

  it('Admin. se marca en todo su hub', () => {
    for (const ruta of ['/admin', '/aseguradoras', '/usuarios/x', '/bitacora']) {
      expect(destinoActivo('/admin', ruta), ruta).toBe(true);
    }
  });

  it('Inicio solo se marca en la raíz', () => {
    expect(destinoActivo('/', '/')).toBe(true);
    expect(destinoActivo('/', '/pagos')).toBe(false);
  });
});
