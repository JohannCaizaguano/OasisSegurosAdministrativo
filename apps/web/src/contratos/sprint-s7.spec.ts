import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  ACCIONES_AUDITORIA,
  actualizarPolizaSchema,
  crearPolizaSchema,
  cuentaClienteItemSchema,
  DatosPlantilla,
  filaPolizaImportacionSchema,
  FORMATO_NUMERO_POLIZA,
  indicadoresPersonalSchema,
  listarCuentasClienteQuerySchema,
  listarCuentasClienteRespuestaSchema,
  listarPolizasQuerySchema,
  pagoLoteFallidoSchema,
  pagoLoteValidadoSchema,
  PLANTILLAS_CORREO,
  polizaSchema,
  registroBitacoraSchema,
  restablecerContrasenaClienteRespuestaSchema,
  validarPagosLoteRespuestaSchema,
  validarPagosLoteSchema,
} from '@oasis/shared';

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';
const ID_2 = '3f2a1c8e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';

const POLIZA_CREACION_BASE = {
  clienteId: ID,
  aseguradoraId: ID,
  ramoId: ID,
  primaTotal: '1500.50',
  fechaInicio: '2026-10-05',
  fechaFin: '2027-10-04',
};

const POLIZA_RESPUESTA_BASE = {
  id: ID,
  numero: 'POL-2026-00001',
  clienteId: ID,
  aseguradoraId: ID,
  ramoId: ID,
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  saldo: '1500.50',
  fechaInicio: '2026-10-05',
  fechaFin: '2027-10-04',
  cobertura: null,
  condiciones: null,
  estado: 'VIGENTE',
  tienePagosValidados: false,
  enMora: false,
  createdAt: '2026-10-05T12:00:00.000Z',
  updatedAt: '2026-10-05T12:00:00.000Z',
};

describe('HU-65: numeración automática de pólizas', () => {
  it('exporta FORMATO_NUMERO_POLIZA con formato POL-AAAA-NNNNN', () => {
    expect(FORMATO_NUMERO_POLIZA.test('POL-2026-00001')).toBe(true);
    expect(FORMATO_NUMERO_POLIZA.test('POL-2026-99999')).toBe(true);
    expect(FORMATO_NUMERO_POLIZA.test('POL-2026-001')).toBe(false);
    expect(FORMATO_NUMERO_POLIZA.test('POL-26-00001')).toBe(false);
    expect(FORMATO_NUMERO_POLIZA.test('REC-2026-00001')).toBe(false);
  });

  it('crearPolizaSchema acepta una póliza sin numero y rechaza si se envía numero', () => {
    expect(crearPolizaSchema.safeParse(POLIZA_CREACION_BASE).success).toBe(true);
    expect(
      crearPolizaSchema.safeParse({ ...POLIZA_CREACION_BASE, numero: 'POL-2026-00001' }).success,
    ).toBe(false);
  });

  it('actualizarPolizaSchema rechaza numero', () => {
    expect(actualizarPolizaSchema.safeParse({ numero: 'POL-2026-00002' }).success).toBe(false);
  });

  it('polizaSchema mantiene numero como obligatorio en respuesta', () => {
    expect(polizaSchema.safeParse(POLIZA_RESPUESTA_BASE).success).toBe(true);
    const { numero: _, ...sinNumero } = POLIZA_RESPUESTA_BASE;
    expect(polizaSchema.safeParse(sinNumero).success).toBe(false);
  });

  it('filaPolizaImportacionSchema no exige numero', () => {
    const resultado = filaPolizaImportacionSchema.safeParse({
      identificacionCliente: '1710034065',
      rucAseguradora: '1790012345001',
      ramo: 'Vehículos',
      primaTotal: '1234.50',
      fechaInicio: '2026-01-31',
      fechaFin: '2027-01-30',
    });
    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data).not.toHaveProperty('numero');
    }
  });
});

describe('HU-67: pólizas por vencer e indicador', () => {
  it('listarPolizasQuerySchema acepta venceEnDias 30 o 60 (coercido) y rechaza otros valores', () => {
    const r30 = listarPolizasQuerySchema.safeParse({ venceEnDias: '30' });
    const r60 = listarPolizasQuerySchema.safeParse({ venceEnDias: 60 });
    expect(r30.success && r30.data.venceEnDias).toBe(30);
    expect(r60.success && r60.data.venceEnDias).toBe(60);

    const invalido = listarPolizasQuerySchema.safeParse({ venceEnDias: '45' });
    expect(invalido.success).toBe(false);
    expect(invalido.error?.issues[0]?.message).toBe('Solo se admite 30 o 60 días');
  });

  it('listarPolizasQuerySchema valida venceDesde y venceHasta y exige venceHasta >= venceDesde', () => {
    expect(
      listarPolizasQuerySchema.safeParse({
        venceDesde: '2026-12-01',
        venceHasta: '2026-12-31',
      }).success,
    ).toBe(true);
    expect(
      listarPolizasQuerySchema.safeParse({
        venceDesde: '2026-12-01',
        venceHasta: '2026-12-01',
      }).success,
    ).toBe(true);
    expect(listarPolizasQuerySchema.safeParse({ venceDesde: '01/12/2026' }).success).toBe(false);

    const invertido = listarPolizasQuerySchema.safeParse({
      venceDesde: '2026-12-31',
      venceHasta: '2026-12-01',
    });
    expect(invertido.success).toBe(false);
    expect(invertido.error?.issues[0]?.path).toEqual(['venceHasta']);
  });

  it('polizaSchema acepta diasParaVencer entero, null o ausente', () => {
    expect(polizaSchema.safeParse({ ...POLIZA_RESPUESTA_BASE, diasParaVencer: 15 }).success).toBe(
      true,
    );
    expect(polizaSchema.safeParse({ ...POLIZA_RESPUESTA_BASE, diasParaVencer: 0 }).success).toBe(
      true,
    );
    expect(polizaSchema.safeParse({ ...POLIZA_RESPUESTA_BASE, diasParaVencer: null }).success).toBe(
      true,
    );
    expect(polizaSchema.safeParse(POLIZA_RESPUESTA_BASE).success).toBe(true);
    expect(polizaSchema.safeParse({ ...POLIZA_RESPUESTA_BASE, diasParaVencer: 1.5 }).success).toBe(
      false,
    );
  });

  it('indicadoresPersonalSchema exige polizasPorVencer30Dias entero no negativo', () => {
    const meses = Array.from({ length: 12 }, (_, i) => ({
      mes: `2026-${String(i + 1).padStart(2, '0')}`,
      monto: '0.00',
      pagos: 0,
    }));
    const base = {
      generadoEn: '2026-12-06T12:00:00.000Z',
      porValidar: { total: 0, monto: '0.00', antiguos: [] },
      cobranza: {
        meses,
        mesActual: '0.00',
        mesAnterior: '0.00',
        esperadoMes: '0.00',
        cubiertoMes: '0.00',
      },
      cartera: {
        alDia: '0.00',
        porVencer: '0.00',
        vencida: '0.00',
        cuotasPorVencer: 0,
        cuotasVencidas: 0,
      },
      polizas: { vigentes: 1, enMora: 0, primaVigente: '100.00', clientesActivos: 1 },
      polizasPorVencer30Dias: 3,
      recibos: { anclados: 0, enProceso: 0, fallidos: 0 },
      porAseguradora: [],
      porRamo: [],
      proximasCuotas: [],
    };
    expect(indicadoresPersonalSchema.safeParse(base).success).toBe(true);
    expect(
      indicadoresPersonalSchema.safeParse({ ...base, polizasPorVencer30Dias: -1 }).success,
    ).toBe(false);
    const { polizasPorVencer30Dias: _, ...sinCampo } = base;
    expect(indicadoresPersonalSchema.safeParse(sinCampo).success).toBe(false);
  });
});

describe('HU-71: validación de pagos en lote', () => {
  it('validarPagosLoteSchema exige entre 1 y 50 UUIDs y confirmado: true', () => {
    expect(validarPagosLoteSchema.safeParse({ pagoIds: [ID], confirmado: true }).success).toBe(
      true,
    );
    expect(
      validarPagosLoteSchema.safeParse({ pagoIds: Array(50).fill(ID), confirmado: true }).success,
    ).toBe(true);
    expect(validarPagosLoteSchema.safeParse({ pagoIds: [], confirmado: true }).success).toBe(false);
    expect(
      validarPagosLoteSchema.safeParse({ pagoIds: Array(51).fill(ID), confirmado: true }).success,
    ).toBe(false);
    expect(
      validarPagosLoteSchema.safeParse({ pagoIds: ['no-uuid'], confirmado: true }).success,
    ).toBe(false);
    expect(validarPagosLoteSchema.safeParse({ pagoIds: [ID], confirmado: false }).success).toBe(
      false,
    );
  });

  it('validarPagosLoteRespuestaSchema valida validados y fallidos', () => {
    const validado = { pagoId: ID, reciboId: ID_2, codigo: 'RC-0123456789AB' };
    const fallido = {
      pagoId: ID_2,
      motivo: 'MONTO_SUPERA_SALDO',
      mensaje: 'El monto supera el saldo pendiente',
    };
    expect(pagoLoteValidadoSchema.safeParse(validado).success).toBe(true);
    expect(pagoLoteFallidoSchema.safeParse(fallido).success).toBe(true);
    expect(
      validarPagosLoteRespuestaSchema.safeParse({
        validados: [validado],
        fallidos: [fallido],
      }).success,
    ).toBe(true);
    expect(validarPagosLoteRespuestaSchema.safeParse({ validados: [] }).success).toBe(false);
  });
});

describe('HU-60: administración de cuentas de clientes', () => {
  it('listarCuentasClienteQuerySchema coerciona activo desde texto booleano y aplica paginación', () => {
    const defecto = listarCuentasClienteQuerySchema.safeParse({});
    expect(defecto.success && defecto.data).toEqual({ page: 1, pageSize: 20 });

    const activos = listarCuentasClienteQuerySchema.safeParse({
      activo: 'true',
      q: '  ana  ',
      page: '2',
    });
    expect(activos.success && activos.data).toEqual({
      page: 2,
      pageSize: 20,
      q: 'ana',
      activo: true,
    });

    const inactivos = listarCuentasClienteQuerySchema.safeParse({ activo: 'false' });
    expect(inactivos.success && inactivos.data.activo).toBe(false);

    expect(listarCuentasClienteQuerySchema.safeParse({ activo: 'talvez' }).success).toBe(false);
  });

  it('cuentaClienteItemSchema y listarCuentasClienteRespuestaSchema validan la respuesta con o sin ultimoIngresoEn', () => {
    const item = {
      id: ID,
      email: 'cliente@oasis.com',
      nombre: 'Ana Pérez',
      activo: true,
      debeCambiarContrasena: false,
      clienteId: ID_2,
      clienteNombre: 'Ana Pérez',
      clienteIdentificacion: '1710034065',
      clienteActivo: true,
      createdAt: '2026-11-20T10:00:00.000Z',
    };
    expect(cuentaClienteItemSchema.safeParse(item).success).toBe(true);
    expect(
      cuentaClienteItemSchema.safeParse({ ...item, ultimoIngresoEn: '2026-11-21T10:00:00.000Z' })
        .success,
    ).toBe(true);
    expect(
      listarCuentasClienteRespuestaSchema.safeParse({
        data: [item],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      }).success,
    ).toBe(true);
  });

  it('restablecerContrasenaClienteRespuestaSchema exige contrasenaTemporal y correoEnviado', () => {
    expect(
      restablecerContrasenaClienteRespuestaSchema.safeParse({
        contrasenaTemporal: 'Temp.1234',
        correoEnviado: true,
      }).success,
    ).toBe(true);
    expect(
      restablecerContrasenaClienteRespuestaSchema.safeParse({
        contrasenaTemporal: 'Temp.1234',
      }).success,
    ).toBe(false);
  });

  it('ACCIONES_AUDITORIA incluye RESTABLECER y PLANTILLAS_CORREO incluye contrasena-restablecida', () => {
    expect(ACCIONES_AUDITORIA).toContain('RESTABLECER');
    expect(PLANTILLAS_CORREO).toContain('contrasena-restablecida');
    const datos: DatosPlantilla<'contrasena-restablecida'> = {
      nombre: 'Ana Pérez',
      email: 'ana@oasis.com',
      contrasenaTemporal: 'Temp.1234',
      enlaceInicioSesion: 'http://localhost:5173/ingresar',
    };
    expectTypeOf(datos.contrasenaTemporal).toEqualTypeOf<string>();
  });
});

describe('HU-66: bitácora del sistema sin usuario', () => {
  const base = {
    id: ID,
    accion: 'CAMBIAR_ESTADO',
    entidad: 'Poliza',
    entidadId: ID_2,
    ip: null,
    detalle: { estadoAnterior: 'VIGENTE', estadoNuevo: 'VENCIDA', origen: 'SISTEMA' },
    creadoEn: '2026-12-06T05:05:00.000Z',
  };

  it('permite usuarioId null y usuario null para eventos del sistema', () => {
    expect(
      registroBitacoraSchema.safeParse({
        ...base,
        usuarioId: null,
        usuario: null,
      }).success,
    ).toBe(true);
  });

  it('acepta usuario con id, nombre, email y rol para eventos con actor', () => {
    expect(
      registroBitacoraSchema.safeParse({
        ...base,
        usuarioId: ID,
        usuario: {
          id: ID,
          nombre: 'Admin Oasis',
          email: 'admin@oasis.com',
          rol: 'ADMIN',
        },
      }).success,
    ).toBe(true);
  });
});
