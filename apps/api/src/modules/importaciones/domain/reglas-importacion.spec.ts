import type {
  FilaClienteImportacion,
  FilaPagoAseguradora,
  FilaPolizaImportacion,
} from '@oasis/shared';

import type {
  FilaValidada,
  PolizaReferenciaPago,
  ReferenciasImportacion,
  ReferenciasPagosAseguradora,
} from './importacion';
import { resolverClientes, resolverPagosAseguradora, resolverPolizas } from './reglas-importacion';

function referencias(parcial: Partial<ReferenciasImportacion> = {}): ReferenciasImportacion {
  return {
    clientesPorIdentificacion: new Map(),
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

  it('acumula los errores de cliente inexistente, inactivo, RUC y ramo', () => {
    const resuelto = resolverPolizas(
      [
        poliza(2, { identificacionCliente: '9999999999' }),
        poliza(3, { identificacionCliente: '1710034065' }),
        poliza(4, {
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

describe('resolverPagosAseguradora (HU-50, D2)', () => {
  const HOY = '2026-06-20';
  const ASEGURADORA_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const POLIZA_1: PolizaReferenciaPago = {
    id: '11111111-1111-4111-8111-111111111111',
    numero: 'POL-2026-00001',
    clienteId: 'cliente-1',
    aseguradoraId: ASEGURADORA_ID,
    ramoId: 'ramo-vida',
    estado: 'VIGENTE',
    fechaInicio: '2026-01-01',
    fechaFin: '2026-12-31',
    primaTotal: '1000.00',
    saldo: '300.00',
  };
  const POLIZA_2: PolizaReferenciaPago = {
    id: '22222222-2222-4222-8222-222222222222',
    numero: 'POL-2026-00002',
    clienteId: 'cliente-1',
    aseguradoraId: ASEGURADORA_ID,
    ramoId: 'ramo-vida',
    estado: 'VIGENTE',
    fechaInicio: '2026-02-01',
    fechaFin: '2026-12-31',
    primaTotal: '500.00',
    saldo: '500.00',
  };

  function refsPagos(
    parcial: Partial<ReferenciasPagosAseguradora> = {},
  ): ReferenciasPagosAseguradora {
    return {
      aseguradoraExiste: true,
      aseguradoraActiva: true,
      clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
      ramosPorCodigoONombre: new Map([
        ['vida', 'ramo-vida'],
        ['salud', 'ramo-salud'],
      ]),
      polizasDeAseguradora: [POLIZA_1],
      polizasOtrasAseguradorasPorClienteRamo: new Set(),
      referenciasExistentesPorPoliza: new Map(),
      metodoDebitoBancarioId: 'metodo-debito',
      ...parcial,
    };
  }

  function filaPago(
    fila: number,
    datos: Partial<FilaPagoAseguradora> = {},
  ): FilaValidada<FilaPagoAseguradora> {
    return {
      fila,
      datos: {
        identificacionCliente: '1710034065',
        ramo: 'VIDA',
        fechaCobro: '2026-06-15',
        monto: '100.00',
        referencia: `REF-${fila}`,
        ...datos,
      },
    };
  }

  it('marca error RN-23 cuando la póliza del cliente/ramo pertenece a otra aseguradora', () => {
    const resuelto = resolverPagosAseguradora(
      [filaPago(2, { ramo: 'SALUD' })],
      refsPagos({
        polizasOtrasAseguradorasPorClienteRamo: new Set(['cliente-1:ramo-salud']),
      }),
      HOY,
    );

    expect(resuelto.pagos).toEqual([]);
    expect(resuelto.validas).toEqual([]);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        columna: 'ramo',
        mensaje: expect.stringContaining('aseguradora'),
      }),
    ]);
  });

  it('marca error RN-01 cuando la póliza está vencida o cancelada', () => {
    const resuelto = resolverPagosAseguradora(
      [filaPago(2)],
      refsPagos({
        polizasDeAseguradora: [{ ...POLIZA_1, fechaFin: '2026-06-19' }],
      }),
      HOY,
    );

    expect(resuelto.pagos).toEqual([]);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        columna: 'ramo',
        mensaje: expect.stringContaining('RN-01'),
      }),
    ]);
  });

  it('devuelve candidatas en vista previa cuando hay >1 pólizas vigentes y las resuelve con resoluciones al confirmar (RN-23)', () => {
    const refs = refsPagos({ polizasDeAseguradora: [POLIZA_1, POLIZA_2] });

    const vistaPrevia = resolverPagosAseguradora([filaPago(2)], refs, HOY);
    expect(vistaPrevia.errores).toEqual([]);
    expect(vistaPrevia.validas).toHaveLength(1);
    expect(vistaPrevia.validas[0].datos.candidatas).toEqual([
      {
        id: POLIZA_1.id,
        numero: POLIZA_1.numero,
        fechaInicio: POLIZA_1.fechaInicio,
        fechaFin: POLIZA_1.fechaFin,
        primaTotal: POLIZA_1.primaTotal,
      },
      {
        id: POLIZA_2.id,
        numero: POLIZA_2.numero,
        fechaInicio: POLIZA_2.fechaInicio,
        fechaFin: POLIZA_2.fechaFin,
        primaTotal: POLIZA_2.primaTotal,
      },
    ]);

    const sinResolver = resolverPagosAseguradora([filaPago(2)], refs, HOY, {
      exigirResolucion: true,
    });
    expect(sinResolver.pagos).toEqual([]);
    expect(sinResolver.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        columna: 'ramo',
        mensaje: expect.stringContaining('RN-23'),
      }),
    ]);

    const resuelta = resolverPagosAseguradora([filaPago(2)], refs, HOY, {
      exigirResolucion: true,
      resoluciones: { '2': POLIZA_2.id },
    });
    expect(resuelta.errores).toEqual([]);
    expect(resuelta.pagos).toEqual([
      expect.objectContaining({ fila: 2, polizaId: POLIZA_2.id, monto: '100.00' }),
    ]);

    const resolucionInvalida = resolverPagosAseguradora([filaPago(2)], refs, HOY, {
      exigirResolucion: true,
      resoluciones: { '2': '99999999-9999-4999-8999-999999999999' },
    });
    expect(resolucionInvalida.pagos).toEqual([]);
    expect(resolucionInvalida.errores).toEqual([
      expect.objectContaining({ fila: 2, columna: 'ramo' }),
    ]);
  });

  it('marca error RN-02 en la segunda fila cuando dos filas de la misma póliza superan juntas el saldo', () => {
    const resuelto = resolverPagosAseguradora(
      [
        filaPago(2, { monto: '200.00', referencia: 'REF-1' }),
        filaPago(3, { monto: '150.00', referencia: 'REF-2' }),
      ],
      refsPagos(),
      HOY,
    );

    expect(resuelto.pagos).toEqual([expect.objectContaining({ fila: 2, monto: '200.00' })]);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({
        fila: 3,
        columna: 'monto',
        mensaje: expect.stringContaining('RN-02'),
      }),
    ]);
  });

  it('marca error RN-22 si la referencia ya existe en BD o se repite en el archivo para la misma póliza', () => {
    const resuelto = resolverPagosAseguradora(
      [
        filaPago(2, { monto: '50.00', referencia: 'YA-EN-BD' }),
        filaPago(3, { monto: '50.00', referencia: 'DUP-ARCHIVO' }),
        filaPago(4, { monto: '50.00', referencia: 'DUP-ARCHIVO' }),
      ],
      refsPagos({
        referenciasExistentesPorPoliza: new Map([[POLIZA_1.id, new Set(['YA-EN-BD'])]]),
      }),
      HOY,
    );

    expect(resuelto.pagos).toEqual([
      expect.objectContaining({ fila: 3, referencia: 'DUP-ARCHIVO' }),
    ]);
    expect(resuelto.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        columna: 'referencia',
        mensaje: expect.stringContaining('RN-22'),
      }),
      expect.objectContaining({
        fila: 4,
        columna: 'referencia',
        mensaje: expect.stringContaining('RN-22'),
      }),
    ]);
  });
});
