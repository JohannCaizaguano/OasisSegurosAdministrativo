import type { FilaClienteImportacion, ResumenImportacion } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ReferenciasImportacion, ReferenciasPagosAseguradora } from '../../domain/importacion';
import type {
  AlmacenVistaPreviaPort,
  VistaPreviaGuardada,
} from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';
import { ConfirmarImportacionUseCase } from './confirmar-importacion.use-case';

const USUARIO_ID = '11111111-1111-4111-8111-111111111111';
const OTRO_USUARIO_ID = '22222222-2222-4222-8222-222222222222';
const ID = '33333333-3333-4333-8333-333333333333';
const ASEGURADORA_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RELOJ: ClockPort = { ahora: () => new Date('2026-06-20T15:00:00.000Z') };

const RESUMEN: ResumenImportacion = {
  id: ID,
  tipo: 'CLIENTES',
  archivoNombre: 'clientes.csv',
  totalFilas: 5,
  importadas: 3,
  conError: 2,
  creadoEn: '2026-12-02T12:00:00.000Z',
  resumen: { errores: [] },
};

type VistaClientes = Extract<VistaPreviaGuardada, { tipo: 'CLIENTES' }>;

function cliente(
  fila: number,
  identificacion: string,
): { fila: number; datos: FilaClienteImportacion } {
  return {
    fila,
    datos: {
      tipoIdentificacion: 'CEDULA',
      identificacion,
      nombres: 'Ana',
      apellidos: 'Pérez',
      email: `ana${fila}@example.com`,
    },
  };
}

function vistaClientes(parcial: Partial<VistaClientes> = {}): VistaClientes {
  return {
    usuarioId: USUARIO_ID,
    tipo: 'CLIENTES',
    archivoNombre: 'clientes.csv',
    total: 5,
    errores: [{ fila: 6, columna: 'email', mensaje: 'Correo electrónico inválido' }],
    validas: [cliente(2, '1710034065'), cliente(3, '1710034066'), cliente(4, '1710034067')],
    ...parcial,
  };
}

function referencias(parcial: Partial<ReferenciasImportacion> = {}): ReferenciasImportacion {
  return {
    clientesPorIdentificacion: new Map(),
    aseguradorasPorRuc: new Map(),
    ramosPorCodigoONombre: new Map(),
    ...parcial,
  };
}

function referenciasPagos(
  parcial: Partial<ReferenciasPagosAseguradora> = {},
): ReferenciasPagosAseguradora {
  return {
    aseguradoraExiste: true,
    aseguradoraActiva: true,
    clientesPorIdentificacion: new Map(),
    ramosPorCodigoONombre: new Map(),
    polizasDeAseguradora: [],
    polizasOtrasAseguradorasPorClienteRamo: new Set(),
    referenciasExistentesPorPoliza: new Map(),
    metodoDebitoBancarioId: 'metodo-debito',
    ...parcial,
  };
}

function crearDobles(
  vista: VistaPreviaGuardada | null,
  refs: ReferenciasImportacion = referencias(),
  refsPagos: ReferenciasPagosAseguradora = referenciasPagos(),
) {
  const almacen: AlmacenVistaPreviaPort = {
    guardar: jest.fn(),
    leer: jest.fn().mockResolvedValue(vista),
    tomar: jest.fn().mockResolvedValue(vista),
  };
  const importaciones: ImportacionesRepositoryPort = {
    buscarReferencias: jest.fn().mockResolvedValue(refs),
    buscarReferenciasPagosAseguradora: jest.fn().mockResolvedValue(refsPagos),
    insertarClientes: jest.fn().mockResolvedValue({ insertadas: 3, errores: [] }),
    insertarPolizas: jest.fn().mockResolvedValue({ insertadas: 1, errores: [] }),
    crearImportacion: jest.fn().mockResolvedValue(RESUMEN),
    crearImportacionConPagos: jest.fn().mockResolvedValue({
      ...RESUMEN,
      tipo: 'PAGOS_ASEGURADORA',
    }),
    buscarParaValidacion: jest.fn(),
    listar: jest.fn(),
    buscarErrores: jest.fn(),
  };
  return {
    almacen,
    importaciones,
    caso: new ConfirmarImportacionUseCase(almacen, importaciones, RELOJ),
  };
}

describe('ConfirmarImportacionUseCase (HU-34, D10)', () => {
  it('importa las 3 válidas y crea la Importacion con su resumen', async () => {
    const deps = crearDobles(vistaClientes());

    const resumen = await deps.caso.ejecutar(ID, USUARIO_ID);

    expect(resumen).toEqual(RESUMEN);
    expect(deps.importaciones.insertarClientes).toHaveBeenCalledWith([
      expect.objectContaining({ fila: 2, identificacion: '1710034065' }),
      expect.objectContaining({ fila: 3, identificacion: '1710034066' }),
      expect.objectContaining({ fila: 4, identificacion: '1710034067' }),
    ]);
    expect(deps.importaciones.crearImportacion).toHaveBeenCalledWith({
      tipo: 'CLIENTES',
      archivoNombre: 'clientes.csv',
      totalFilas: 5,
      importadas: 3,
      conError: 2,
      usuarioId: USUARIO_ID,
      resumen: { errores: [{ fila: 6, columna: 'email', mensaje: 'Correo electrónico inválido' }] },
    });
    expect(deps.almacen.tomar).toHaveBeenCalledWith(ID);
  });

  it('responde 404 si la vista previa la pidió otro usuario', async () => {
    const deps = crearDobles(vistaClientes());

    await expect(deps.caso.ejecutar(ID, OTRO_USUARIO_ID)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.importaciones.insertarClientes).not.toHaveBeenCalled();
    expect(deps.importaciones.crearImportacion).not.toHaveBeenCalled();
  });

  it('la vista de otro usuario no se consume', async () => {
    const deps = crearDobles(vistaClientes());

    await expect(deps.caso.ejecutar(ID, OTRO_USUARIO_ID)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.almacen.tomar).not.toHaveBeenCalled();
  });

  it('dos confirmaciones del mismo usuario: la segunda recibe 404 y no inserta', async () => {
    const deps = crearDobles(vistaClientes());
    jest.mocked(deps.almacen.tomar).mockResolvedValueOnce(vistaClientes()).mockResolvedValue(null);

    await deps.caso.ejecutar(ID, USUARIO_ID);
    await expect(deps.caso.ejecutar(ID, USUARIO_ID)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.importaciones.insertarClientes).toHaveBeenCalledTimes(1);
    expect(deps.importaciones.crearImportacion).toHaveBeenCalledTimes(1);
  });

  it('responde 404 si la vista previa venció', async () => {
    const deps = crearDobles(null);

    await expect(deps.caso.ejecutar(ID, USUARIO_ID)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.importaciones.buscarReferencias).not.toHaveBeenCalled();
  });

  it('una fila que se invalidó entre la vista previa y la confirmación pasa a errores', async () => {
    const deps = crearDobles(
      vistaClientes(),
      referencias({
        clientesPorIdentificacion: new Map([['1710034066', { id: 'cliente-1', activo: true }]]),
      }),
    );

    jest
      .mocked(deps.importaciones.insertarClientes)
      .mockResolvedValue({ insertadas: 2, errores: [] });
    await deps.caso.ejecutar(ID, USUARIO_ID);

    expect(deps.importaciones.insertarClientes).toHaveBeenCalledWith([
      expect.objectContaining({ fila: 2 }),
      expect.objectContaining({ fila: 4 }),
    ]);
    const datos = jest.mocked(deps.importaciones.crearImportacion).mock.calls[0][0];
    expect(datos.conError).toBe(3);
    const resumen = datos.resumen as { errores: { fila: number; mensaje: string }[] };
    expect(resumen.errores).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fila: 3,
          columna: 'identificacion',
          mensaje: 'Ya existe un cliente con esta identificación',
        }),
      ]),
    );
  });

  it('suma a los errores las filas que la base rechaza al insertar', async () => {
    const deps = crearDobles(vistaClientes());
    jest
      .mocked(deps.importaciones.insertarClientes)
      .mockResolvedValue({ insertadas: 2, errores: [{ fila: 4, columna: '', mensaje: 'Fallo' }] });

    await deps.caso.ejecutar(ID, USUARIO_ID);

    expect(deps.importaciones.crearImportacion).toHaveBeenCalledWith(
      expect.objectContaining({ importadas: 2, conError: 3 }),
    );
  });

  it('importa las pólizas con el cliente, la aseguradora y el ramo resueltos', async () => {
    const vista: VistaPreviaGuardada = {
      usuarioId: USUARIO_ID,
      tipo: 'POLIZAS',
      archivoNombre: 'polizas.csv',
      total: 1,
      errores: [],
      validas: [
        {
          fila: 2,
          datos: {
            identificacionCliente: '1710034065',
            rucAseguradora: '1790000001001',
            ramo: 'VIDA',
            primaTotal: '1200.00',
            fechaInicio: '2026-01-01',
            fechaFin: '2026-12-31',
            numeroCuotas: 1,
          },
        },
      ],
    };
    const deps = crearDobles(
      vista,
      referencias({
        clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
        aseguradorasPorRuc: new Map([['1790000001001', 'aseguradora-1']]),
        ramosPorCodigoONombre: new Map([['vida', 'ramo-1']]),
      }),
    );

    await deps.caso.ejecutar(ID, USUARIO_ID);

    expect(deps.importaciones.insertarPolizas).toHaveBeenCalledWith([
      expect.objectContaining({
        fila: 2,
        clienteId: 'cliente-1',
        aseguradoraId: 'aseguradora-1',
        ramoId: 'ramo-1',
      }),
    ]);
  });

  it('confirma PAGOS_ASEGURADORA aplicando resoluciones RN-23 y cuenta filas ambiguas sin resolver como error (HU-50)', async () => {
    const POLIZA_1 = '11111111-1111-4111-8111-111111111111';
    const POLIZA_2 = '22222222-2222-4222-8222-222222222222';
    const vista: VistaPreviaGuardada = {
      usuarioId: USUARIO_ID,
      tipo: 'PAGOS_ASEGURADORA',
      aseguradoraId: ASEGURADORA_ID,
      archivoNombre: 'pagos.csv',
      total: 2,
      errores: [],
      validas: [
        {
          fila: 2,
          datos: {
            identificacionCliente: '1710034065',
            ramo: 'VIDA',
            fechaCobro: '2026-06-15',
            monto: '100.00',
            referencia: 'REF-1',
          },
        },
        {
          fila: 3,
          datos: {
            identificacionCliente: '1710034065',
            ramo: 'VIDA',
            fechaCobro: '2026-06-15',
            monto: '80.00',
            referencia: 'REF-2',
          },
        },
      ],
    };
    const deps = crearDobles(
      vista,
      referencias(),
      referenciasPagos({
        clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
        ramosPorCodigoONombre: new Map([['vida', 'ramo-vida']]),
        polizasDeAseguradora: [
          {
            id: POLIZA_1,
            numero: 'POL-2026-00001',
            clienteId: 'cliente-1',
            aseguradoraId: ASEGURADORA_ID,
            ramoId: 'ramo-vida',
            estado: 'VIGENTE',
            fechaInicio: '2026-01-01',
            fechaFin: '2026-12-31',
            primaTotal: '500.00',
            saldo: '500.00',
          },
          {
            id: POLIZA_2,
            numero: 'POL-2026-00002',
            clienteId: 'cliente-1',
            aseguradoraId: ASEGURADORA_ID,
            ramoId: 'ramo-vida',
            estado: 'VIGENTE',
            fechaInicio: '2026-02-01',
            fechaFin: '2026-12-31',
            primaTotal: '500.00',
            saldo: '500.00',
          },
        ],
      }),
    );

    await deps.caso.ejecutar(ID, USUARIO_ID, { resoluciones: { '2': POLIZA_2 } });

    expect(deps.importaciones.crearImportacionConPagos).toHaveBeenCalledWith(
      expect.objectContaining({
        aseguradoraId: ASEGURADORA_ID,
        metodoPagoId: 'metodo-debito',
        usuarioId: USUARIO_ID,
        pagos: [
          expect.objectContaining({
            fila: 2,
            polizaId: POLIZA_2,
            monto: '100.00',
            referencia: 'REF-1',
          }),
        ],
        erroresPrevios: [
          expect.objectContaining({
            fila: 3,
            columna: 'ramo',
            mensaje: expect.stringContaining('RN-23'),
          }),
        ],
      }),
    );
  });
});
