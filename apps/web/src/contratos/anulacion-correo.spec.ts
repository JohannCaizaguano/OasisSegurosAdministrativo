import { describe, expect, it, expectTypeOf } from 'vitest';

import {
  anularReciboSchema,
  DatosPlantilla,
  ESTADOS_PAGO,
  estadoPagoSchema,
  PLANTILLAS_CORREO,
  PlantillaCorreo,
  reciboDetalleSchema,
} from '@oasis/shared';

/**
 * HU-27 (anular recibo), HU-39 y HT-12 (correo). El tipo de los datos de cada plantilla evita
 * `any` en el worker y en las pruebas.
 */

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';
const HEX32 = `0x${'ab'.repeat(32)}`;

const DETALLE = {
  id: ID,
  codigo: 'RC-0123456789AB',
  estado: 'ANULADO',
  idOnchain: HEX32,
  hashRecibo: HEX32,
  txHash: HEX32,
  creadoEn: '2026-11-04T10:00:00.000Z',
  enviadoEn: '2026-11-04T10:00:05.000Z',
  ancladoEn: '2026-11-04T10:00:10.000Z',
  pagoId: ID,
  numeroPoliza: 'POL-001',
  blockNumber: '42',
  chainId: 80002,
  contractAddress: '0x0000000000000000000000000000000000000001',
  intentos: 1,
  explorerUrl: 'https://amoy.polygonscan.com',
  motivoAnulacion: 'Pago duplicado',
  anuladoEn: '2026-11-05T09:00:00.000Z',
};

describe('anularReciboSchema (HU-27, D17)', () => {
  it('exige la confirmación explícita', () => {
    const resultado = anularReciboSchema.safeParse({ confirmado: false, motivo: 'Pago duplicado' });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.path).toEqual(['confirmado']);
    expect(resultado.error?.issues[0]?.message).toBe('Debe confirmar la anulación para continuar');
  });

  it('exige un motivo de 10 a 300 caracteres', () => {
    expect(anularReciboSchema.safeParse({ confirmado: true, motivo: 'Duplicado' }).success).toBe(
      false,
    );
    expect(
      anularReciboSchema.safeParse({ confirmado: true, motivo: 'Pago duplicado' }).success,
    ).toBe(true);
    expect(
      anularReciboSchema.safeParse({ confirmado: true, motivo: 'a'.repeat(300) }).success,
    ).toBe(true);
    expect(
      anularReciboSchema.safeParse({ confirmado: true, motivo: 'a'.repeat(301) }).success,
    ).toBe(false);
  });

  it('reporta el motivo corto en su campo', () => {
    const resultado = anularReciboSchema.safeParse({ confirmado: true, motivo: 'Duplicado' });
    expect(resultado.error?.issues.map((issue) => issue.path)).toEqual([['motivo']]);
    expect(resultado.error?.issues[0]?.message).toBe('El motivo debe tener al menos 10 caracteres');
  });
});

describe('ESTADOS_PAGO suma ANULADO (HU-27, D17)', () => {
  it('el pago anulado deja de contar para el saldo', () => {
    expect(ESTADOS_PAGO).toEqual(['REGISTRADO', 'VALIDADO', 'RECHAZADO', 'ANULADO']);
    expect(estadoPagoSchema.safeParse('ANULADO').success).toBe(true);
  });
});

describe('reciboDetalleSchema con la anulación (D17)', () => {
  it('trae el motivo y la fecha de anulación, o null si sigue vigente', () => {
    expect(reciboDetalleSchema.safeParse(DETALLE).success).toBe(true);
    expect(
      reciboDetalleSchema.safeParse({
        ...DETALLE,
        estado: 'ANCLADO',
        motivoAnulacion: null,
        anuladoEn: null,
      }).success,
    ).toBe(true);
  });

  it('exige ambos campos: el detalle no los puede omitir', () => {
    const { motivoAnulacion: _, anuladoEn: __, ...sinAnulacion } = DETALLE;
    expect(reciboDetalleSchema.safeParse(sinAnulacion).success).toBe(false);
  });
});

describe('PLANTILLAS_CORREO y sus datos (D15, D16, HU-60, HU-31, HU-52)', () => {
  it('incluye las diez plantillas vigentes, en orden', () => {
    expect(PLANTILLAS_CORREO).toEqual([
      'cuenta-creada',
      'contrasena-restablecida',
      'recuperar-contrasena',
      'pago-validado',
      'pago-rechazado',
      'recordatorio-cuota',
      'aviso-personal',
      'aviso-cambio-contrasena',
      'aviso-cambio-rol',
      'aviso-cambio-totp',
    ]);
  });

  it('los datos de «cuenta-creada» tipan la contraseña temporal y el enlace', () => {
    const datos: DatosPlantilla<'cuenta-creada'> = {
      nombre: 'Ana Pérez',
      email: 'ana@oasis.com',
      contrasenaTemporal: 'Temporal-1234',
      enlaceInicioSesion: 'http://localhost:5173/ingresar',
    };
    expectTypeOf(datos.contrasenaTemporal).toEqualTypeOf<string>();
    expect(datos.enlaceInicioSesion).toContain('/ingresar');
  });

  it('los datos de «pago-validado» llevan el código y el enlace de verificación', () => {
    const datos: DatosPlantilla<'pago-validado'> = {
      nombre: 'Ana Pérez',
      numeroPoliza: 'POL-001',
      monto: '120.00',
      fechaPago: '2026-11-03',
      codigoRecibo: 'RC-0123456789AB',
      enlaceVerificacion: 'http://localhost:5173/recibos/verificar/RC-0123456789AB',
    };
    expectTypeOf(datos.codigoRecibo).toEqualTypeOf<string>();
    expect(datos.enlaceVerificacion).toContain('/recibos/verificar/');
  });

  it('los datos de «pago-rechazado» llevan el motivo', () => {
    const datos: DatosPlantilla<'pago-rechazado'> = {
      nombre: 'Ana Pérez',
      numeroPoliza: 'POL-001',
      monto: '120.00',
      fechaPago: '2026-11-03',
      motivo: 'El monto no coincide con la notificación',
    };
    expectTypeOf(datos.motivo).toEqualTypeOf<string>();
  });

  it('toda plantilla del catálogo tiene sus datos tipados', () => {
    expectTypeOf<PlantillaCorreo>().toEqualTypeOf<
      | 'cuenta-creada'
      | 'contrasena-restablecida'
      | 'recuperar-contrasena'
      | 'pago-validado'
      | 'pago-rechazado'
      | 'recordatorio-cuota'
      | 'aviso-personal'
      | 'aviso-cambio-contrasena'
      | 'aviso-cambio-rol'
      | 'aviso-cambio-totp'
    >();
  });
});
