import type { HojaLeida } from './filas';
import { mapearYValidar } from './filas';

function hoja(encabezados: string[], filas: unknown[][]): HojaLeida {
  return { encabezados, filas, filaInicialDatos: 2, filasDeDatos: filas.length };
}

const ENCABEZADOS_CLIENTES = [
  'Tipo de Identificación',
  'Cédula',
  'Nombres',
  'Apellidos',
  'Razón Social',
  'Correo',
  'Teléfono',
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

describe('mapearYValidar (HU-34, D9)', () => {
  it('un CSV con 3 filas válidas y 2 inválidas devuelve las válidas y los errores por fila y columna', () => {
    const resultado = mapearYValidar(
      hoja(ENCABEZADOS_CLIENTES, [
        ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', '0991234567'],
        ['RUC', '1790000001001', '', '', 'Acme S.A.', 'ventas@acme.com', ''],
        ['PASAPORTE', 'ab123', 'Luis', 'Mora', '', 'luis@example.com', ''],
        ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'no-es-correo', ''],
        ['OTRO', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', ''],
      ]),
      'CLIENTES',
    );

    expect(resultado.tipo).toBe('CLIENTES');
    expect(resultado.total).toBe(5);
    if (resultado.tipo !== 'CLIENTES') throw new Error('tipo inesperado');
    expect(resultado.filas.map((fila) => fila.fila)).toEqual([2, 3, 4]);
    expect(resultado.filas[2].datos.identificacion).toBe('AB123');
    expect(resultado.errores).toEqual([
      expect.objectContaining({ fila: 5, columna: 'email' }),
      expect.objectContaining({ fila: 6, columna: 'tipoIdentificacion' }),
    ]);
    expect(resultado.faltantes).toEqual([]);
  });

  it('reconoce los alias de los encabezados y salta las filas vacías sin contar las', () => {
    const resultado = mapearYValidar(
      hoja(
        ['tipo_id', 'documento', 'nombre', 'apellido', 'empresa', 'correo', 'celular'],
        [
          ['', '', '', '', '', '', ''],
          ['CEDULA', '1710034065', 'Ana', 'Pérez', '', 'ana@example.com', ''],
        ],
      ),
      'CLIENTES',
    );

    expect(resultado.total).toBe(1);
    if (resultado.tipo !== 'CLIENTES') throw new Error('tipo inesperado');
    expect(resultado.filas[0]).toMatchObject({
      fila: 3,
      datos: { identificacion: '1710034065', email: 'ana@example.com' },
    });
  });

  it('acepta la columna opcional direccion en importación de CLIENTES (HU-54)', () => {
    const resultado = mapearYValidar(
      hoja(
        [...ENCABEZADOS_CLIENTES, 'Dirección'],
        [
          [
            'CEDULA',
            '1710034065',
            'Ana',
            'Pérez',
            '',
            'ana@example.com',
            '0991234567',
            'Av. República 100',
          ],
        ],
      ),
      'CLIENTES',
    );

    if (resultado.tipo !== 'CLIENTES') throw new Error('tipo inesperado');
    expect(resultado.errores).toEqual([]);
    expect(resultado.filas[0]?.datos.direccion).toBe('Av. República 100');
  });

  it('normaliza fechas dd/mm/aaaa, series de Excel como texto y montos con separador de miles', () => {
    const resultado = mapearYValidar(
      hoja(ENCABEZADOS_POLIZAS, [
        ['1710034065', '1790000001001', 'vida', '1.234,50', '01/01/2026', '46053', ''],
      ]),
      'POLIZAS',
    );

    if (resultado.tipo !== 'POLIZAS') throw new Error('tipo inesperado');
    expect(resultado.filas[0].datos).toMatchObject({
      primaTotal: '1234.50',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-01-31',
      numeroCuotas: 1,
    });
  });

  it('rechaza una prima que no alcanza para las cuotas pedidas', () => {
    const resultado = mapearYValidar(
      hoja(ENCABEZADOS_POLIZAS, [
        ['1710034065', '1790000001001', 'VIDA', '0.01', '01/01/2026', '31/12/2026', '2'],
      ]),
      'POLIZAS',
    );

    if (resultado.tipo !== 'POLIZAS') throw new Error('tipo inesperado');
    expect(resultado.filas).toEqual([]);
    expect(resultado.errores).toEqual([
      expect.objectContaining({ fila: 2, columna: 'numeroCuotas' }),
    ]);
  });

  it('informa las columnas obligatorias que faltan sin validar filas', () => {
    const resultado = mapearYValidar(
      hoja(['identificacion', 'email'], [['1710034065', 'ana@example.com']]),
      'CLIENTES',
    );

    expect(resultado.faltantes).toEqual(['tipoIdentificacion']);
    expect(resultado.filas).toEqual([]);
    expect(resultado.errores).toEqual([]);
  });

  it('marca el campo obligatorio vacío con su mensaje en español', () => {
    const resultado = mapearYValidar(
      hoja(ENCABEZADOS_CLIENTES, [['CEDULA', '', 'Ana', 'Pérez', '', 'ana@example.com', '']]),
      'CLIENTES',
    );

    if (resultado.tipo !== 'CLIENTES') throw new Error('tipo inesperado');
    expect(resultado.errores).toEqual([
      expect.objectContaining({
        fila: 2,
        columna: 'identificacion',
        mensaje: 'La identificación es obligatoria',
      }),
    ]);
  });

  it.each(['numero', 'Número de Póliza', 'nro poliza', 'no poliza', 'poliza'])(
    'rechaza con ENCABEZADOS_INVALIDOS (422) si la importación de pólizas incluye la columna prohibida %p (HU-65)',
    (columnaProhibida) => {
      let errorCapturado: unknown;
      try {
        mapearYValidar(
          hoja(
            [columnaProhibida, ...ENCABEZADOS_POLIZAS],
            [
              [
                'POL-2026-00001',
                '1710034065',
                '1790000001001',
                'VIDA',
                '100',
                '01/01/2026',
                '31/12/2026',
                '1',
              ],
            ],
          ),
          'POLIZAS',
        );
      } catch (error: unknown) {
        errorCapturado = error;
      }

      expect(errorCapturado).toMatchObject({
        codigo: 'REGLA_NEGOCIO',
        detalles: expect.objectContaining({ motivo: 'ENCABEZADOS_INVALIDOS' }),
      });
    },
  );

  it('parsea filas de PAGOS_ASEGURADORA con fechas Excel/dd-mm-aaaa y reporta errores por fila (HU-50)', () => {
    const resultado = mapearYValidar(
      hoja(
        ['identificacionCliente', 'ramo', 'fechaCobro', 'monto', 'referencia'],
        [
          ['1710034065', 'VIDA', '15/06/2026', '100.50', 'DEB-001'],
          ['1710034065', 'SALUD', '46053', '1.250,00', 'DEB-002'],
          ['1710034065', 'VIDA', '15/06/2026', '50.00', ''],
        ],
      ),
      'PAGOS_ASEGURADORA',
    );

    expect(resultado.tipo).toBe('PAGOS_ASEGURADORA');
    expect(resultado.total).toBe(3);
    if (resultado.tipo !== 'PAGOS_ASEGURADORA') throw new Error('tipo inesperado');
    expect(resultado.faltantes).toEqual([]);
    expect(resultado.filas).toEqual([
      {
        fila: 2,
        datos: {
          identificacionCliente: '1710034065',
          ramo: 'VIDA',
          fechaCobro: '2026-06-15',
          monto: '100.50',
          referencia: 'DEB-001',
        },
      },
      {
        fila: 3,
        datos: {
          identificacionCliente: '1710034065',
          ramo: 'SALUD',
          fechaCobro: '2026-01-31',
          monto: '1250.00',
          referencia: 'DEB-002',
        },
      },
    ]);
    expect(resultado.errores).toEqual([
      expect.objectContaining({ fila: 4, columna: 'referencia' }),
    ]);
  });
});
