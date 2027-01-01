import type { ReferenciasImportacion, ReferenciasPagosAseguradora } from '../../domain/importacion';
import type { HojaLeida } from '../../domain/filas';
import { MAX_BYTES_ARCHIVO } from '../../domain/limites';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { AlmacenVistaPreviaPort } from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';
import type { LectorHojasPort } from '../ports/lector-hojas.port';
import { VistaPreviaImportacionUseCase } from './vista-previa-importacion.use-case';

const USUARIO_ID = '11111111-1111-4111-8111-111111111111';
const ASEGURADORA_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RELOJ: ClockPort = { ahora: () => new Date('2026-06-20T15:00:00.000Z') };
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
  'identificacionCliente',
  'rucAseguradora',
  'ramo',
  'primaTotal',
  'fechaInicio',
  'fechaFin',
  'numeroCuotas',
];
const ENCABEZADOS_PAGOS = ['identificacionCliente', 'ramo', 'fechaCobro', 'monto', 'referencia'];

function hoja(encabezados: string[], filas: unknown[][], filasDeDatos = filas.length): HojaLeida {
  return { encabezados, filas, filaInicialDatos: 2, filasDeDatos };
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
  hojaLeida: HojaLeida,
  refs: ReferenciasImportacion = referencias(),
  refsPagos: ReferenciasPagosAseguradora = referenciasPagos(),
) {
  const lector: LectorHojasPort = {
    leer: jest.fn().mockResolvedValue(hojaLeida),
    escribir: jest.fn(),
  };
  const almacen: AlmacenVistaPreviaPort = {
    guardar: jest.fn().mockResolvedValue(undefined),
    leer: jest.fn(),
    tomar: jest.fn(),
  };
  const importaciones: ImportacionesRepositoryPort = {
    buscarReferencias: jest.fn().mockResolvedValue(refs),
    buscarReferenciasPagosAseguradora: jest.fn().mockResolvedValue(refsPagos),
    insertarClientes: jest.fn(),
    insertarPolizas: jest.fn(),
    crearImportacion: jest.fn(),
    crearImportacionConPagos: jest.fn(),
    buscarParaValidacion: jest.fn(),
    listar: jest.fn(),
    buscarErrores: jest.fn(),
  };
  return {
    lector,
    almacen,
    importaciones,
    caso: new VistaPreviaImportacionUseCase(lector, almacen, importaciones, RELOJ),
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
      expect.objectContaining({ identificaciones: ['1710034065', '1710034065'] }),
    );
  });

  it('resuelve la póliza con su cliente, aseguradora y ramo antes de guardarla', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS_POLIZAS, [
        ['1710034065', '1790000001001', 'Vida', '1200.00', '01/01/2026', '31/12/2026', ''],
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
      expect.objectContaining({ numeroCuotas: 1, primaTotal: '1200.00' }),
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

  it('exige aseguradoraId en vista previa de PAGOS_ASEGURADORA (HU-50)', async () => {
    const deps = crearDobles(hoja(ENCABEZADOS_PAGOS, []));

    await expect(
      deps.caso.ejecutar({ tipo: 'PAGOS_ASEGURADORA', usuarioId: USUARIO_ID, archivo: ARCHIVO }),
    ).rejects.toMatchObject({ codigo: 'VALIDACION' });
    expect(deps.almacen.guardar).not.toHaveBeenCalled();
  });

  it('responde 404 si la aseguradora no existe en PAGOS_ASEGURADORA', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS_PAGOS, [['1710034065', 'VIDA', '15/06/2026', '100.00', 'REF-1']]),
      referencias(),
      referenciasPagos({ aseguradoraExiste: false, aseguradoraActiva: false }),
    );

    await expect(
      deps.caso.ejecutar({
        tipo: 'PAGOS_ASEGURADORA',
        aseguradoraId: ASEGURADORA_ID,
        usuarioId: USUARIO_ID,
        archivo: ARCHIVO,
      }),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('guarda aseguradoraId y devuelve candidatas y errores en vista previa de PAGOS_ASEGURADORA (HU-50)', async () => {
    const deps = crearDobles(
      hoja(ENCABEZADOS_PAGOS, [
        ['1710034065', 'VIDA', '15/06/2026', '100.00', 'REF-1'],
        ['1710034065', 'SALUD', '15/06/2026', '50.00', 'REF-2'],
      ]),
      referencias(),
      referenciasPagos({
        clientesPorIdentificacion: new Map([['1710034065', { id: 'cliente-1', activo: true }]]),
        ramosPorCodigoONombre: new Map([
          ['vida', 'ramo-vida'],
          ['salud', 'ramo-salud'],
        ]),
        polizasDeAseguradora: [
          {
            id: '11111111-1111-4111-8111-111111111111',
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
            id: '22222222-2222-4222-8222-222222222222',
            numero: 'POL-2026-00002',
            clienteId: 'cliente-1',
            aseguradoraId: ASEGURADORA_ID,
            ramoId: 'ramo-vida',
            estado: 'VIGENTE',
            fechaInicio: '2026-02-01',
            fechaFin: '2026-12-31',
            primaTotal: '400.00',
            saldo: '400.00',
          },
        ],
        polizasOtrasAseguradorasPorClienteRamo: new Set(['cliente-1:ramo-salud']),
      }),
    );

    const respuesta = await deps.caso.ejecutar({
      tipo: 'PAGOS_ASEGURADORA',
      aseguradoraId: ASEGURADORA_ID,
      usuarioId: USUARIO_ID,
      archivo: ARCHIVO,
    });

    expect(respuesta.aseguradoraId).toBe(ASEGURADORA_ID);
    expect(respuesta.validas).toHaveLength(1);
    expect(respuesta.validas[0]).toMatchObject({
      referencia: 'REF-1',
      candidatas: expect.arrayContaining([
        expect.objectContaining({ numero: 'POL-2026-00001' }),
        expect.objectContaining({ numero: 'POL-2026-00002' }),
      ]),
    });
    expect(respuesta.errores).toEqual([
      expect.objectContaining({
        fila: 3,
        columna: 'ramo',
        mensaje: expect.stringContaining('RN-23'),
      }),
    ]);
    expect(deps.almacen.guardar).toHaveBeenCalledWith(
      respuesta.id,
      expect.objectContaining({
        tipo: 'PAGOS_ASEGURADORA',
        aseguradoraId: ASEGURADORA_ID,
      }),
    );
  });
});
