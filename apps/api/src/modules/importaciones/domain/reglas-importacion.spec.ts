import type { FilaClienteImportacion, FilaPolizaImportacion } from '@oasis/shared';

import type { FilaValidada, ReferenciasImportacion } from './importacion';
import { resolverClientes, resolverPolizas } from './reglas-importacion';

function referencias(parcial: Partial<ReferenciasImportacion> = {}): ReferenciasImportacion {
  return {
    clientesPorIdentificacion: new Map(),
    numerosDePoliza: new Set(),
    aseguradorasPorRuc: new Map(),
    ramosPorCodigoONombre: new Map(),
    ...parcial,
  };
}

function cliente(
  fila: number,
  datos: Partial<FilaClienteImportacion> = {},
): FilaValidada<FilaClienteImportacion> {
  return {
    fila,
    datos: {
      tipoIdentificacion: 'CEDULA',
      identificacion: '1710034065',
      nombres: 'Ana',
      apellidos: 'Pérez',
      email: 'ana@example.com',
      ...datos,
    },
  };
}

function poliza(
  fila: number,
  datos: Partial<FilaPolizaImportacion> = {},
): FilaValidada<FilaPolizaImportacion> {
  return {
    fila,
    datos: {
      numero: 'POL-001',
      identificacionCliente: '1710034065',
      rucAseguradora: '1790000001001',
      ramo: 'VIDA',
      primaTotal: '1200.00',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-12-31',
      numeroCuotas: 1,
      ...datos,
    },
  };
}

describe('resolverClientes (HU-34, D10)', () => {
  it('una identificación repetida en el archivo es error en la segunda fila', () => {
    const resuelto = resolverClientes(
      [cliente(2), cliente(3, { identificacion: '1710034065' })],
      referencias(),
    );

    expect(resuelto.validas.map((fila) => fila.fila)).toEqual([2]);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({ fila: 3, columna: 'identificacion' }),
    ]);
    expect(resuelto.errores[0].mensaje).toContain('Ya existe');
  });

  it('una identificación que ya existe en la base es error «Ya existe» y nunca una actualización', () => {
    const resuelto = resolverClientes(
      [cliente(2), cliente(3, { identificacion: '1790000001001', tipoIdentificacion: 'RUC' })],
      referencias({
        clientesPorIdentificacion: new Map([
          ['1790000001001', { id: 'cliente-existente', activo: true }],
        ]),
      }),
    );

    expect(resuelto.validas.map((fila) => fila.fila)).toEqual([2]);
    expect(resuelto.clientes).toHaveLength(1);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({
        fila: 3,
        columna: 'identificacion',
        mensaje: 'Ya existe un cliente con esta identificación',
      }),
    ]);
  });
});

describe('resolverPolizas (HU-34, D10)', () => {
  const REFERENCIAS_VALIDAS = referencias({
    clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
    aseguradorasPorRuc: new Map([['1790000001001', 'aseguradora-1']]),
    ramosPorCodigoONombre: new Map([['vida', 'ramo-1']]),
  });

  it('resuelve cliente, aseguradora y ramo y deja lista la fila para insertar', () => {
    const resuelto = resolverPolizas([poliza(2)], REFERENCIAS_VALIDAS);

    expect(resuelto.errores).toEqual([]);
    expect(resuelto.polizas).toEqual([
      {
        fila: 2,
        numero: 'POL-001',
        clienteId: 'cliente-1',
        aseguradoraId: 'aseguradora-1',
        ramoId: 'ramo-1',
        primaTotal: '1200.00',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-12-31',
        numeroCuotas: 1,
        cobertura: undefined,
        condiciones: undefined,
      },
    ]);
  });

  it('resuelve el ramo por nombre sin tildes ni mayúsculas', () => {
    const resuelto = resolverPolizas(
      [poliza(2, { ramo: 'EQUIPOS ELECTRÓNICOS' })],
      referencias({
        clientesPorIdentificacion: REFERENCIAS_VALIDAS.clientesPorIdentificacion,
        aseguradorasPorRuc: REFERENCIAS_VALIDAS.aseguradorasPorRuc,
        ramosPorCodigoONombre: new Map([['equipos electronicos', 'ramo-2']]),
      }),
    );

    expect(resuelto.polizas[0].ramoId).toBe('ramo-2');
  });

  it('un número de póliza repetido en el archivo es error en la segunda fila', () => {
    const resuelto = resolverPolizas([poliza(2), poliza(3)], REFERENCIAS_VALIDAS);

    expect(resuelto.polizas.map((fila) => fila.fila)).toEqual([2]);
    expect(resuelto.errores).toEqual([expect.objectContaining({ fila: 3, columna: 'numero' })]);
  });

  it('un número que ya existe en la base es error «Ya existe»', () => {
    const resuelto = resolverPolizas([poliza(2)], {
      ...REFERENCIAS_VALIDAS,
      numerosDePoliza: new Set(['POL-001']),
    });

    expect(resuelto.polizas).toEqual([]);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        mensaje: 'Ya existe una póliza con este número',
      }),
    ]);
  });

  it('acumula los errores de cliente inexistente, inactivo, RUC y ramo', () => {
    const resuelto = resolverPolizas(
      [
        poliza(2, { identificacionCliente: '9999999999' }),
        poliza(3, { numero: 'POL-002', identificacionCliente: '1710034065' }),
        poliza(4, {
          numero: 'POL-003',
          identificacionCliente: '1710034065',
          rucAseguradora: '1790000002001',
          ramo: 'NO EXISTE',
        }),
      ],
      referencias({
        clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: false }]]),
        aseguradorasPorRuc: new Map([['1790000001001', 'aseguradora-1']]),
        ramosPorCodigoONombre: new Map([['vida', 'ramo-1']]),
      }),
    );

    expect(resuelto.polizas).toEqual([]);
    expect(resuelto.errores.map((error) => [error.fila, error.columna])).toEqual([
      [2, 'identificacionCliente'],
      [3, 'identificacionCliente'],
      [4, 'identificacionCliente'],
      [4, 'rucAseguradora'],
      [4, 'ramo'],
    ]);
  });
});
