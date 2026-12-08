import { Aseguradora } from '../../domain/aseguradora';
import type { AseguradorasRepositoryPort } from '../ports/aseguradoras.repository.port';
import {
  ActualizarAseguradoraUseCase,
  CambiarEstadoAseguradoraUseCase,
  CrearAseguradoraUseCase,
  ObtenerAseguradoraUseCase,
} from './aseguradoras.use-cases';

const ASEGURADORA_ID = '44444444-4444-4444-4444-444444444444';

function crearAseguradora(parcial: Partial<Parameters<typeof Aseguradora.reconstituir>[0]> = {}) {
  return Aseguradora.reconstituir({
    id: ASEGURADORA_ID,
    nombre: 'Aseguradora del Pacífico C.A.',
    ruc: '1790012345001',
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    ...parcial,
  });
}

function crearDobles(aseguradora: Aseguradora | null = crearAseguradora()) {
  const aseguradoras: AseguradorasRepositoryPort = {
    crear: jest.fn().mockResolvedValue(aseguradora),
    listar: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(aseguradora),
    actualizar: jest.fn().mockResolvedValue(aseguradora),
    cambiarEstado: jest.fn().mockResolvedValue(aseguradora),
    resumenCartera: jest.fn().mockResolvedValue({
      totalPolizas: 5,
      polizasVigentes: 3,
      primaVigenteTotal: '1500.00',
      carteraVencidaTotal: '250.00',
    }),
    existeRuc: jest.fn().mockResolvedValue(false),
  };
  return { aseguradoras };
}

describe('CrearAseguradoraUseCase', () => {
  it('rechaza un RUC duplicado con 409 en el campo ruc', async () => {
    const deps = crearDobles();
    jest.mocked(deps.aseguradoras.existeRuc).mockResolvedValue(true);
    const caso = new CrearAseguradoraUseCase(deps.aseguradoras);

    await expect(
      caso.ejecutar({ nombre: 'Otra Aseguradora', ruc: '1790012345001' }),
    ).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'ruc', motivo: 'RUC_DUPLICADO' },
    });
    expect(deps.aseguradoras.crear).not.toHaveBeenCalled();
  });
});

describe('ActualizarAseguradoraUseCase', () => {
  it('al editar, permite conservar el mismo RUC', async () => {
    const deps = crearDobles();
    const caso = new ActualizarAseguradoraUseCase(deps.aseguradoras);

    await caso.ejecutar(ASEGURADORA_ID, { nombre: 'Nombre Nuevo', ruc: '1790012345001' });

    expect(deps.aseguradoras.existeRuc).not.toHaveBeenCalled();
    expect(deps.aseguradoras.actualizar).toHaveBeenCalledWith(ASEGURADORA_ID, {
      nombre: 'Nombre Nuevo',
      ruc: '1790012345001',
    });
  });
});

describe('CambiarEstadoAseguradoraUseCase (HU-75)', () => {
  it('desactiva una aseguradora existente sin eliminar sus pólizas (RN-09)', async () => {
    const inactiva = crearAseguradora({ activo: false });
    const deps = crearDobles();
    jest.mocked(deps.aseguradoras.cambiarEstado).mockResolvedValue(inactiva);
    const caso = new CambiarEstadoAseguradoraUseCase(deps.aseguradoras);

    const resultado = await caso.ejecutar(ASEGURADORA_ID, false);

    expect(resultado.activo).toBe(false);
    expect(deps.aseguradoras.cambiarEstado).toHaveBeenCalledWith(ASEGURADORA_ID, false);
  });

  it('lanza 404 si la aseguradora no existe', async () => {
    const deps = crearDobles(null);
    const caso = new CambiarEstadoAseguradoraUseCase(deps.aseguradoras);

    await expect(caso.ejecutar(ASEGURADORA_ID, true)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });
});

describe('ObtenerAseguradoraUseCase (HU-76)', () => {
  it('devuelve el detalle de la aseguradora con su resumen de pólizas y cartera', async () => {
    const deps = crearDobles();
    const caso = new ObtenerAseguradoraUseCase(deps.aseguradoras);

    const resultado = await caso.ejecutar(ASEGURADORA_ID);

    expect(resultado.aseguradora.id).toBe(ASEGURADORA_ID);
    expect(resultado.totalPolizas).toBe(5);
    expect(resultado.polizasVigentes).toBe(3);
    expect(resultado.primaVigenteTotal).toBe('1500.00');
    expect(resultado.carteraVencidaTotal).toBe('250.00');
  });
});
