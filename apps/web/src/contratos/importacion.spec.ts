import { describe, expect, it } from 'vitest';

import {
  crearSolicitudTitularSchema,
  ESTADOS_SOLICITUD_TITULAR,
  filaClienteImportacionSchema,
  filaPolizaImportacionSchema,
  resolverSolicitudTitularSchema,
  resumenImportacionSchema,
  solicitudTitularSchema,
  TIPOS_IMPORTACION,
  TIPOS_SOLICITUD_TITULAR,
  vistaPreviaImportacionSchema,
} from '@oasis/shared';

/**
 * HU-34 (importación) y HU-53 (solicitudes del titular). Las filas heredan las reglas del alta
 * manual (RN-11 incluida) y suman el preprocesado de fechas y montos de D11.
 */

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';

const FILA_POLIZA = {
  identificacionCliente: '1710034065',
  rucAseguradora: '1790012345001',
  ramo: 'Vehículos',
  primaTotal: '1234.50',
  fechaInicio: '2026-01-31',
  fechaFin: '2027-01-30',
};

function fechaDeEntrada(fechaInicio: unknown) {
  const resultado = filaPolizaImportacionSchema.safeParse({
    ...FILA_POLIZA,
    fechaInicio,
  });
  return resultado.success ? resultado.data.fechaInicio : resultado.error?.issues;
}

describe('TIPOS_IMPORTACION (HU-34, D9, HU-50)', () => {
  it('incluye clientes, pólizas y pagos notificados por la aseguradora', () => {
    expect(TIPOS_IMPORTACION).toEqual(['CLIENTES', 'POLIZAS', 'PAGOS_ASEGURADORA']);
  });
});

describe('filaClienteImportacionSchema (HU-34, D11)', () => {
  const fila = {
    tipoIdentificacion: 'CEDULA',
    identificacion: '1710034065',
    nombres: 'Ana',
    apellidos: 'Pérez',
    email: 'ana@oasis.com',
    telefono: '0999999999',
  };

  it('acepta una fila con las mismas reglas del alta manual', () => {
    const resultado = filaClienteImportacionSchema.safeParse(fila);
    expect(resultado.success).toBe(true);
    expect(resultado.success && resultado.data.identificacion).toBe('1710034065');
  });

  it('rechaza una cédula inválida en su columna (RN-11)', () => {
    const resultado = filaClienteImportacionSchema.safeParse({
      ...fila,
      identificacion: '1712345678',
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues.map((issue) => issue.path)).toEqual([['identificacion']]);
    expect(resultado.error?.issues[0]?.message).toBe('Dígito verificador de la cédula inválido');
  });

  it('rechaza un correo inválido en su columna', () => {
    const resultado = filaClienteImportacionSchema.safeParse({ ...fila, email: 'ana' });
    expect(resultado.error?.issues.map((issue) => issue.path)).toEqual([['email']]);
  });
});

describe('filaPolizaImportacionSchema: fechas (D11)', () => {
  it('acepta dd/mm/aaaa, ISO y el número de serie de Excel como la misma fecha', () => {
    expect(fechaDeEntrada('31/01/2026')).toBe('2026-01-31');
    expect(fechaDeEntrada('2026-01-31')).toBe('2026-01-31');
    expect(fechaDeEntrada(46053)).toBe('2026-01-31');
  });

  it('rechaza una fecha imposible en su columna', () => {
    const issues = fechaDeEntrada('31/02/2026');
    expect(Array.isArray(issues) && issues[0]?.path).toEqual(['fechaInicio']);
  });

  it('exige que la fecha de fin sea posterior a la de inicio', () => {
    const resultado = filaPolizaImportacionSchema.safeParse({
      ...FILA_POLIZA,
      fechaInicio: '31/01/2026',
      fechaFin: '30/01/2026',
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues.map((issue) => issue.path)).toEqual([['fechaFin']]);
  });
});

describe('filaPolizaImportacionSchema: montos (D11)', () => {
  it('acepta el formato local y el punto decimal y los deja en el monto canónico', () => {
    const local = filaPolizaImportacionSchema.safeParse({
      ...FILA_POLIZA,
      primaTotal: '1.234,50',
    });
    const punto = filaPolizaImportacionSchema.safeParse({
      ...FILA_POLIZA,
      primaTotal: '1234.50',
    });
    expect(local.success && local.data.primaTotal).toBe('1234.50');
    expect(punto.success && punto.data.primaTotal).toBe('1234.50');
  });

  it('acepta el número que entrega Excel y lo deja con dos decimales', () => {
    const resultado = filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, primaTotal: 1234.5 });
    expect(resultado.success && resultado.data.primaTotal).toBe('1234.50');
  });

  it('rechaza un monto no numérico o negativo en su columna', () => {
    const noNumerico = filaPolizaImportacionSchema.safeParse({
      ...FILA_POLIZA,
      primaTotal: 'abc',
    });
    expect(noNumerico.success).toBe(false);
    expect(noNumerico.error?.issues.every((issue) => issue.path[0] === 'primaTotal')).toBe(true);
    expect(
      filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, primaTotal: '-5' }).success,
    ).toBe(false);
    expect(filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, primaTotal: '0' }).success).toBe(
      false,
    );
  });
});

describe('filaPolizaImportacionSchema: identificación y ramo (D11, RN-11)', () => {
  it('valida la identificación del cliente según su longitud', () => {
    expect(
      filaPolizaImportacionSchema
        .safeParse({
          ...FILA_POLIZA,
          identificacionCliente: '1712345678',
        })
        .error?.issues.map((i) => i.path),
    ).toEqual([['identificacionCliente']]);
    expect(
      filaPolizaImportacionSchema.safeParse({
        ...FILA_POLIZA,
        identificacionCliente: '1790012345001',
      }).success,
    ).toBe(true);
  });

  it('valida el RUC de la aseguradora en su columna', () => {
    expect(
      filaPolizaImportacionSchema
        .safeParse({ ...FILA_POLIZA, rucAseguradora: '1790012345002' })
        .error?.issues.map((i) => i.path),
    ).toEqual([['rucAseguradora']]);
  });

  it('acepta el ramo por nombre («Vehículos») o por código', () => {
    expect(
      filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, ramo: 'Vehículos' }).success,
    ).toBe(true);
    expect(
      filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, ramo: 'VEHICULOS' }).success,
    ).toBe(true);
    expect(filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, ramo: '  ' }).success).toBe(
      false,
    );
  });
});

describe('filaPolizaImportacionSchema: número de cuotas (D11)', () => {
  it('sin número de cuotas, la póliza importada nace con una', () => {
    const resultado = filaPolizaImportacionSchema.safeParse(FILA_POLIZA);
    expect(resultado.success && resultado.data.numeroCuotas).toBe(1);
  });

  it('acepta el número de cuotas como número o como texto', () => {
    const numero = filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, numeroCuotas: 3 });
    const texto = filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, numeroCuotas: '3' });
    expect(numero.success && numero.data.numeroCuotas).toBe(3);
    expect(texto.success && texto.data.numeroCuotas).toBe(3);
  });

  it('rechaza cero, más de 24 cuotas o un texto que no es número', () => {
    expect(filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, numeroCuotas: 0 }).success).toBe(
      false,
    );
    expect(
      filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, numeroCuotas: 25 }).success,
    ).toBe(false);
    expect(
      filaPolizaImportacionSchema.safeParse({ ...FILA_POLIZA, numeroCuotas: 'varias' }).success,
    ).toBe(false);
  });
});

describe('vistaPreviaImportacionSchema (HU-34, D9)', () => {
  const error = { fila: 4, columna: 'identificacion', mensaje: 'Dígito verificador inválido' };

  it('lleva las filas válidas, los errores por fila y el total', () => {
    const resultado = vistaPreviaImportacionSchema.safeParse({
      id: ID,
      total: 2,
      validas: [{ ...FILA_POLIZA }],
      errores: [error],
    });
    expect(resultado.success).toBe(true);
  });

  it('exige el identificador de la vista previa y la forma del error', () => {
    expect(
      vistaPreviaImportacionSchema.safeParse({ total: 0, validas: [], errores: [] }).success,
    ).toBe(false);
    expect(
      vistaPreviaImportacionSchema.safeParse({
        id: ID,
        total: 1,
        validas: [],
        errores: [{ fila: 1, mensaje: 'x' }],
      }).success,
    ).toBe(false);
  });
});

describe('resumenImportacionSchema (HU-34, D10)', () => {
  it('describe la importación confirmada', () => {
    expect(
      resumenImportacionSchema.safeParse({
        id: ID,
        tipo: 'POLIZAS',
        archivoNombre: 'polizas.xlsx',
        totalFilas: 10,
        importadas: 8,
        conError: 2,
        creadoEn: '2026-11-20T10:00:00.000Z',
        resumen: { errores: [] },
      }).success,
    ).toBe(true);
  });

  it('exige un tipo válido y los conteos', () => {
    expect(
      resumenImportacionSchema.safeParse({
        id: ID,
        tipo: 'PAGOS_ASEGURADORA',
        archivoNombre: 'x.xlsx',
        totalFilas: 1,
        importadas: 1,
        conError: 0,
        creadoEn: '2026-11-20T10:00:00.000Z',
        resumen: {},
      }).success,
    ).toBe(true);
    expect(
      resumenImportacionSchema.safeParse({
        id: ID,
        tipo: 'DESCONOCIDO',
        archivoNombre: 'x.xlsx',
        totalFilas: 1,
        importadas: 1,
        conError: 0,
        creadoEn: '2026-11-20T10:00:00.000Z',
        resumen: {},
      }).success,
    ).toBe(false);
  });
});

describe('solicitudes del titular (HU-53, D12)', () => {
  it('los tipos y estados son los de la decisión', () => {
    expect(TIPOS_SOLICITUD_TITULAR).toEqual(['ACCESO', 'RECTIFICACION', 'ELIMINACION']);
    expect(ESTADOS_SOLICITUD_TITULAR).toEqual(['PENDIENTE', 'RESUELTA', 'RECHAZADA']);
  });

  it('crear exige cliente y tipo', () => {
    expect(crearSolicitudTitularSchema.safeParse({ clienteId: ID, tipo: 'ACCESO' }).success).toBe(
      true,
    );
    expect(crearSolicitudTitularSchema.safeParse({ clienteId: ID }).success).toBe(false);
    expect(crearSolicitudTitularSchema.safeParse({ clienteId: ID, tipo: 'OTRO' }).success).toBe(
      false,
    );
  });

  it('resolver exige una nota de 5 a 500 caracteres', () => {
    expect(resolverSolicitudTitularSchema.safeParse({ nota: 'Entregado al titular' }).success).toBe(
      true,
    );
    expect(resolverSolicitudTitularSchema.safeParse({ nota: 'cort' }).success).toBe(false);
    expect(resolverSolicitudTitularSchema.safeParse({ nota: 'a'.repeat(501) }).success).toBe(false);
  });

  it('el listado trae el vencimiento y si está por vencer', () => {
    expect(
      solicitudTitularSchema.safeParse({
        id: ID,
        clienteId: ID,
        clienteNombre: 'Ana Pérez',
        tipo: 'ACCESO',
        recibidaEn: '2026-11-20T10:00:00.000Z',
        venceEn: '2026-11-30T10:00:00.000Z',
        estado: 'PENDIENTE',
        resueltaEn: null,
        resueltaPorId: null,
        detalleCliente: null,
        nota: null,
        porVencer: true,
      }).success,
    ).toBe(true);
  });
});
