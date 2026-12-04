import { describe, expect, it } from 'vitest';

import {
  ACCIONES_AUDITORIA,
  aceptarPoliticaSchema,
  crearCuentaClienteSchema,
  cuentaClienteRespuestaSchema,
  ENTIDADES_AUDITADAS,
  ESTADOS_CUENTA,
  estadoCuentaSchema,
  POLITICA_DATOS_VERSION,
  sesionActualSchema,
} from '@oasis/shared';

/**
 * HU-05 (cuenta del cliente), HU-33 (política de datos) y `/auth/me` (D2 y D4 de S6). El contrato
 * vive en `@oasis/shared` y lo consumen el API (entradas) y la SPA (respuestas).
 */

const USUARIO = {
  id: '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d',
  email: 'cliente@oasis.com',
  nombre: 'Ana Pérez',
  rol: 'CLIENTE',
  activo: true,
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

describe('crearCuentaClienteSchema (HU-05, D1)', () => {
  it('acepta un cuerpo vacío: el correo por defecto es el del cliente', () => {
    const resultado = crearCuentaClienteSchema.safeParse({});
    expect(resultado.success && resultado.data).toEqual({});
  });

  it('normaliza el correo alternativo (recorta y pasa a minúsculas)', () => {
    const resultado = crearCuentaClienteSchema.safeParse({ email: '  Ana.Perez@Oasis.COM ' });
    expect(resultado.success && resultado.data.email).toBe('ana.perez@oasis.com');
  });

  it('trata el correo vacío como ausente', () => {
    const resultado = crearCuentaClienteSchema.safeParse({ email: '' });
    expect(resultado.success && resultado.data.email).toBeUndefined();
  });

  it('rechaza un correo inválido en su campo', () => {
    const resultado = crearCuentaClienteSchema.safeParse({ email: 'no-es-un-correo' });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues.map((issue) => issue.path)).toEqual([['email']]);
    expect(resultado.error?.issues[0]?.message).toBe('Correo electrónico inválido');
  });
});

describe('cuentaClienteRespuestaSchema (D1)', () => {
  it('entrega el usuario, la contraseña temporal y si se envió el correo', () => {
    const resultado = cuentaClienteRespuestaSchema.safeParse({
      usuario: USUARIO,
      contrasenaTemporal: 'Temporal-1234',
      correoEnviado: true,
    });
    expect(resultado.success).toBe(true);
  });

  it('exige las tres piezas de la respuesta', () => {
    expect(
      cuentaClienteRespuestaSchema.safeParse({
        usuario: USUARIO,
        contrasenaTemporal: 'Temporal-1234',
      }).success,
    ).toBe(false);
    expect(
      cuentaClienteRespuestaSchema.safeParse({ usuario: USUARIO, correoEnviado: false }).success,
    ).toBe(false);
  });
});

describe('ESTADOS_CUENTA (D3)', () => {
  it('son los cuatro estados de la ficha del cliente, en orden', () => {
    expect(ESTADOS_CUENTA).toEqual([
      'SIN_CUENTA',
      'PENDIENTE_PRIMER_INGRESO',
      'ACTIVA',
      'DESACTIVADA',
    ]);
  });

  it('el esquema acepta solo esos estados', () => {
    expect(estadoCuentaSchema.safeParse('PENDIENTE_PRIMER_INGRESO').success).toBe(true);
    expect(estadoCuentaSchema.safeParse('BLOQUEADA').success).toBe(false);
  });
});

describe('POLITICA_DATOS_VERSION (HU-33, D4)', () => {
  it('es la versión vigente del documento', () => {
    expect(POLITICA_DATOS_VERSION).toBe('1.0');
  });
});

describe('aceptarPoliticaSchema (HU-33, D4)', () => {
  it('acepta la versión y la recorta', () => {
    const resultado = aceptarPoliticaSchema.safeParse({ version: ' 1.0 ' });
    expect(resultado.success && resultado.data.version).toBe('1.0');
  });

  it('exige una versión no vacía', () => {
    expect(aceptarPoliticaSchema.safeParse({ version: '' }).success).toBe(false);
    expect(aceptarPoliticaSchema.safeParse({ version: '   ' }).success).toBe(false);
    expect(aceptarPoliticaSchema.safeParse({}).success).toBe(false);
  });
});

describe('sesionActualSchema (/auth/me, D2 y D4)', () => {
  const sesion = {
    id: USUARIO.id,
    email: USUARIO.email,
    rol: 'CLIENTE',
    nombre: USUARIO.nombre,
    clienteId: '3f2a1c8e-4b5d-4e6f-8a9b-0c1d2e3f4a5b',
    debeCambiarContrasena: true,
    politicaPendiente: false,
    politicaAceptadaEn: '2026-11-20T10:00:00.000Z',
  };

  it('suma los avisos del primer ingreso a los datos de la sesión', () => {
    const resultado = sesionActualSchema.safeParse(sesion);
    expect(resultado.success).toBe(true);
  });

  it('exige los dos avisos y admite la política sin aceptar', () => {
    const { debeCambiarContrasena: _, ...sinAviso } = sesion;
    expect(sesionActualSchema.safeParse(sinAviso).success).toBe(false);
    expect(sesionActualSchema.safeParse({ ...sesion, politicaAceptadaEn: null }).success).toBe(
      true,
    );
  });
});

describe('catálogo de auditoría (D4, D10, D12 y D13)', () => {
  it('suma las acciones de política, resolución y anonimización', () => {
    expect(ACCIONES_AUDITORIA).toEqual(
      expect.arrayContaining(['ACEPTAR', 'RESOLVER', 'ANONIMIZAR', 'IMPORTAR']),
    );
  });

  it('suma las entidades auditadas del sprint', () => {
    expect(ENTIDADES_AUDITADAS).toEqual(
      expect.arrayContaining(['Politica', 'SolicitudTitular', 'Importacion']),
    );
  });
});
