import type { FilaClienteImportacion, ResumenImportacion } from '@oasis/shared';

import type { ReferenciasImportacion } from '../../domain/importacion';
import type {
  AlmacenVistaPreviaPort,
  VistaPreviaGuardada,
} from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';
import { ConfirmarImportacionUseCase } from './confirmar-importacion.use-case';

const USUARIO_ID = '11111111-1111-4111-8111-111111111111';
const OTRO_USUARIO_ID = '22222222-2222-4222-8222-222222222222';
const ID = '33333333-3333-4333-8333-333333333333';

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
    numerosDePoliza: new Set(),
    aseguradorasPorRuc: new Map(),
    ramosPorCodigoONombre: new Map(),
    ...parcial,
  };
}

function crearDobles(
  vista: VistaPreviaGuardada | null,
  refs: ReferenciasImportacion = referencias(),
) {
  const almacen: AlmacenVistaPreviaPort = {
    guardar: jest.fn(),
    leer: jest.fn().mockResolvedValue(vista),
    tomar: jest.fn().mockResolvedValue(vista),
  };
  const importaciones: ImportacionesRepositoryPort = {
    buscarReferencias: jest.fn().mockResolvedValue(refs),
    insertarClientes: jest.fn().mockResolvedValue({ insertadas: 3, errores: [] }),
    insertarPolizas: jest.fn().mockResolvedValue({ insertadas: 1, errores: [] }),
    crearImportacion: jest.fn().mockResolvedValue(RESUMEN),
  };
  return {
    almacen,
    importaciones,
    caso: new ConfirmarImportacionUseCase(almacen, importaciones),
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
            numero: 'POL-001',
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
});
