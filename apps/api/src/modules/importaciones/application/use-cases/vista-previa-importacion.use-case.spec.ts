import type { ReferenciasImportacion } from '../../domain/importacion';
import type { HojaLeida } from '../../domain/filas';
import { MAX_BYTES_ARCHIVO } from '../../domain/limites';
import type { AlmacenVistaPreviaPort } from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';
import type { LectorHojasPort } from '../ports/lector-hojas.port';
import { VistaPreviaImportacionUseCase } from './vista-previa-importacion.use-case';

const USUARIO_ID = '11111111-1111-4111-8111-111111111111';
const ENCABEZADOS = [
  'tipoIdentificacion',
  'identificacion',
  'nombres',
  'apellidos',
  'razonSocial',
  'email',
  'telefono',
];
const ENCABEZADOS_POLIZAS = [
  'numero',
  'identificacionCliente',
  'rucAseguradora',
  'ramo',
  'primaTotal',
  'fechaInicio',
  'fechaFin',
  'numeroCuotas',
];

function hoja(encabezados: string[], filas: unknown[][], filasDeDatos = filas.length): HojaLeida {
  return { encabezados, filas, filaInicialDatos: 2, filasDeDatos };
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

function crearDobles(hojaLeida: HojaLeida, refs: ReferenciasImportacion = referencias()) {
  const lector: LectorHojasPort = {
    leer: jest.fn().mockResolvedValue(hojaLeida),
    escribir: jest.fn(),
  };
  const almacen: AlmacenVistaPreviaPort = {
    guardar: jest.fn().mockResolvedValue(undefined),
    leer: jest.fn(),
    borrar: jest.fn(),
  };
  const importaciones: ImportacionesRepositoryPort = {
    buscarReferencias: jest.fn().mockResolvedValue(refs),
    insertarClientes: jest.fn(),
    insertarPolizas: jest.fn(),
    crearImportacion: jest.fn(),
  };
  return {
    lector,
    almacen,
    importaciones,
    caso: new VistaPreviaImportacionUseCase(lector, almacen, importaciones),
  };
}

const ARCHIVO = { nombre: 'clientes.csv', contenido: Buffer.from('contenido') };

describe('VistaPreviaImportacionUseCase (HU-34, D9)', () => {
  it('devuelve 3 válidas y 2 errores y guarda la vista previa con el usuario', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS, [
        ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', ''],
        ['RUC', '1790000001001', '', '', 'Acme S.A.', 'ventas@acme.com', ''],
        ['PASAPORTE', 'ab123', 'Luis', 'Mora', '', 'luis@example.com', ''],
        ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'no-es-correo', ''],
        ['OTRO', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', ''],
      ]),
    );

    const respuesta = await deps.caso.ejecutar({
      tipo: 'CLIENTES',
      usuarioId: USUARIO_ID,
      archivo: ARCHIVO,
    });

    expect(respuesta.total).toBe(5);
    expect(respuesta.validas).toHaveLength(3);
    expect(respuesta.errores.map((error) => [error.fila, error.columna])).toEqual([
      [5, 'email'],
      [6, 'tipoIdentificacion'],
    ]);
    expect(respuesta.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(deps.almacen.guardar).toHaveBeenCalledWith(
      respuesta.id,
      expect.objectContaining({
        usuarioId: USUARIO_ID,
        tipo: 'CLIENTES',
        archivoNombre: 'clientes.csv',
        total: 5,
      }),
    );
  });

  it('responde 422 DEMASIADAS_FILAS con más de 5 000 filas', async () => {
    const deps = crearDobles(hoja(ENCABEZADOS, [['CEDULA', '1710034065', 'Ana', 'Pérez']], 5001));

    await expect(
      deps.caso.ejecutar({ tipo: 'CLIENTES', usuarioId: USUARIO_ID, archivo: ARCHIVO }),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'DEMASIADAS_FILAS' },
    });
    expect(deps.almacen.guardar).not.toHaveBeenCalled();
  });

  it('responde 413 con un archivo de 5 MB + 1 byte y no lo lee', async () => {
    const deps = crearDobles(hoja(ENCABEZADOS, []));
    const archivo = { nombre: 'clientes.csv', contenido: Buffer.alloc(MAX_BYTES_ARCHIVO + 1) };

    await expect(
      deps.caso.ejecutar({ tipo: 'CLIENTES', usuarioId: USUARIO_ID, archivo }),
    ).rejects.toMatchObject({ codigo: 'ARCHIVO_DEMASIADO_GRANDE' });
    expect(deps.lector.leer).not.toHaveBeenCalled();
  });

  it('marca «Ya existe» la identificación que ya está en la base', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS, [['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', '']]),
      referencias({
        clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
      }),
    );

    const respuesta = await deps.caso.ejecutar({
      tipo: 'CLIENTES',
      usuarioId: USUARIO_ID,
      archivo: ARCHIVO,
    });

    expect(respuesta.validas).toEqual([]);
    expect(respuesta.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        columna: 'identificacion',
        mensaje: 'Ya existe un cliente con esta identificación',
      }),
    ]);
  });

  it('marca el error en la segunda fila cuando la identificación se repite en el archivo', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS, [
        ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', ''],
        ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'ana2@example.com', ''],
      ]),
    );

    const respuesta = await deps.caso.ejecutar({
      tipo: 'CLIENTES',
      usuarioId: USUARIO_ID,
      archivo: ARCHIVO,
    });

    expect(respuesta.validas).toHaveLength(1);
    expect(respuesta.errores).toEqual([expect.objectContaining({ fila: 3 })]);
    expect(deps.importaciones.buscarReferencias).toHaveBeenCalledWith(
      expect.objectContaining({ identificaciones: ['1710034065', '1710034065'], numeros: [] }),
    );
  });

  it('resuelve la póliza con su cliente, aseguradora y ramo antes de guardarla', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS_POLIZAS, [
        [
          'POL-001',
          '1710034065',
          '1790000001001',
          'Vida',
          '1200.00',
          '01/01/2026',
          '31/12/2026',
          '',
        ],
      ]),
      referencias({
        clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
        aseguradorasPorRuc: new Map([['1790000001001', 'aseguradora-1']]),
        ramosPorCodigoONombre: new Map([['vida', 'ramo-1']]),
      }),
    );

    const respuesta = await deps.caso.ejecutar({
      tipo: 'POLIZAS',
      usuarioId: USUARIO_ID,
      archivo: ARCHIVO,
    });

    expect(respuesta.validas).toEqual([
      expect.objectContaining({ numero: 'POL-001', numeroCuotas: 1, primaTotal: '1200.00' }),
    ]);
    expect(respuesta.errores).toEqual([]);
  });

  it('responde 422 ENCABEZADOS_INVALIDOS si falta una columna obligatoria', async () => {
    const deps = crearDobles(
      hoja(['identificacion', 'email'], [['1710034065', 'ana@example.com']]),
    );

    await expect(
      deps.caso.ejecutar({ tipo: 'CLIENTES', usuarioId: USUARIO_ID, archivo: ARCHIVO }),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'ENCABEZADOS_INVALIDOS', columnas: ['tipoIdentificacion'] },
    });
  });
});
