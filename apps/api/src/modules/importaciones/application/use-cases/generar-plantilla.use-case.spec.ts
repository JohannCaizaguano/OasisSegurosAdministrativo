import type { HojaPlantilla } from '../../domain/plantilla';
import type { LectorHojasPort } from '../ports/lector-hojas.port';
import { GenerarPlantillaUseCase } from './generar-plantilla.use-case';

function lectorFalso() {
  const lector: LectorHojasPort = {
    leer: jest.fn(),
    escribir: jest.fn().mockResolvedValue(Buffer.from('plantilla')),
  };
  return lector;
}

describe('GenerarPlantillaUseCase (HU-34, D11)', () => {
  it('genera la plantilla de clientes en .xlsx con encabezados, ejemplo e instrucciones', async () => {
    const lector = lectorFalso();
    const caso = new GenerarPlantillaUseCase(lector);

    const generada = await caso.ejecutar('CLIENTES', 'xlsx');

    expect(generada).toEqual({
      nombre: 'plantilla-clientes.xlsx',
      tipoMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      contenido: Buffer.from('plantilla'),
    });
    const hojas = jest.mocked(lector.escribir).mock.calls[0][0] as HojaPlantilla[];
    expect(hojas[0].filas[0]).toEqual([
      'tipoIdentificacion',
      'identificacion',
      'nombres',
      'apellidos',
      'razonSocial',
      'email',
      'telefono',
      'direccion',
    ]);
    expect(hojas[0].filas[1]).toHaveLength(8);
    expect(hojas[1].nombre).toBe('Instrucciones');
  });

  it('genera la plantilla de pólizas en .csv con una sola hoja y las columnas de HU-51', async () => {
    const lector = lectorFalso();
    const caso = new GenerarPlantillaUseCase(lector);

    const generada = await caso.ejecutar('POLIZAS', 'csv');

    expect(generada.nombre).toBe('plantilla-polizas.csv');
    expect(generada.tipoMime).toBe('text/csv; charset=utf-8');
    const hojas = jest.mocked(lector.escribir).mock.calls[0][0] as HojaPlantilla[];
    expect(hojas).toHaveLength(1);
    expect(hojas[0].filas[0]).toEqual([
      'identificacionCliente',
      'rucAseguradora',
      'ramo',
      'primaTotal',
      'fechaInicio',
      'fechaFin',
      'numeroCuotas',
      'cobertura',
      'condiciones',
    ]);
    expect(jest.mocked(lector.escribir).mock.calls[0][1]).toBe('csv');
  });

  it('genera la plantilla de pagos notificados por la aseguradora en .xlsx con 5 columnas e instrucciones (HU-50)', async () => {
    const lector = lectorFalso();
    const caso = new GenerarPlantillaUseCase(lector);

    const generada = await caso.ejecutar('PAGOS_ASEGURADORA', 'xlsx');

    expect(generada.nombre).toBe('plantilla-pagos-aseguradora.xlsx');
    expect(generada.tipoMime).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    const hojas = jest.mocked(lector.escribir).mock.calls[0][0] as HojaPlantilla[];
    expect(hojas).toHaveLength(2);
    expect(hojas[0].filas[0]).toEqual([
      'identificacionCliente',
      'ramo',
      'fechaCobro',
      'monto',
      'referencia',
    ]);
    expect(hojas[0].filas[1]).toHaveLength(5);
    expect(hojas[1].nombre).toBe('Instrucciones');
  });
});
