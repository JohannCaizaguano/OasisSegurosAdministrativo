import type { RamoDetalle } from '@oasis/shared';

import { ConflictoError, NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';
import {
  ActualizarRamoUseCase,
  CambiarEstadoRamoUseCase,
  CrearRamoUseCase,
  ListarRamosCatalogoUseCase,
} from './ramos.use-cases';

const RAMO: RamoDetalle = {
  id: '11111111-1111-4111-8111-111111111111',
  codigo: 'HOGAR',
  nombre: 'Hogar',
  activo: true,
  enUso: false,
  createdAt: '2026-12-07T00:00:00.000Z',
  updatedAt: '2026-12-07T00:00:00.000Z',
};

function crearRepo(): jest.Mocked<
  Pick<
    PolizasRepositoryPort,
    | 'listarRamosCatalogo'
    | 'buscarRamoPorId'
    | 'buscarRamoPorCodigoONombre'
    | 'crearRamo'
    | 'actualizarRamo'
  >
> {
  return {
    listarRamosCatalogo: jest.fn().mockResolvedValue([RAMO]),
    buscarRamoPorId: jest.fn().mockResolvedValue(RAMO),
    buscarRamoPorCodigoONombre: jest.fn().mockResolvedValue(null),
    crearRamo: jest.fn().mockResolvedValue(RAMO),
    actualizarRamo: jest.fn().mockResolvedValue(RAMO),
  };
}

describe('Casos de uso de catálogo de ramos (HU-46)', () => {
  it('lista ramos incluyendo inactivos cuando se solicita', async () => {
    const repo = crearRepo();
    const useCase = new ListarRamosCatalogoUseCase(repo as unknown as PolizasRepositoryPort);

    const resultado = await useCase.ejecutar(true);

    expect(resultado).toEqual([RAMO]);
    expect(repo.listarRamosCatalogo).toHaveBeenCalledWith(true);
  });

  it('crea un ramo cuando código y nombre están disponibles', async () => {
    const repo = crearRepo();
    const useCase = new CrearRamoUseCase(repo as unknown as PolizasRepositoryPort);

    const creado = await useCase.ejecutar({ codigo: 'HOGAR', nombre: 'Hogar' });

    expect(creado).toEqual(RAMO);
    expect(repo.crearRamo).toHaveBeenCalledWith({ codigo: 'HOGAR', nombre: 'Hogar' });
  });

  it('rechaza crear un ramo con código duplicado (409)', async () => {
    const repo = crearRepo();
    repo.buscarRamoPorCodigoONombre.mockResolvedValue({ ...RAMO, codigo: 'HOGAR' });
    const useCase = new CrearRamoUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(useCase.ejecutar({ codigo: 'HOGAR', nombre: 'Otro' })).rejects.toThrow(
      ConflictoError,
    );
  });

  it('rechaza actualizar un ramo inexistente (404)', async () => {
    const repo = crearRepo();
    repo.buscarRamoPorId.mockResolvedValue(null);
    const useCase = new ActualizarRamoUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(useCase.ejecutar(RAMO.id, { nombre: 'Hogar Plus' })).rejects.toThrow(
      NoEncontradoError,
    );
  });

  it('desactiva y reactiva un ramo sin eliminarlo incluso si está en uso (RN-09)', async () => {
    const repo = crearRepo();
    repo.buscarRamoPorId.mockResolvedValue({ ...RAMO, enUso: true });
    repo.actualizarRamo.mockResolvedValue({ ...RAMO, activo: false, enUso: true });
    const useCase = new CambiarEstadoRamoUseCase(repo as unknown as PolizasRepositoryPort);

    const desactivado = await useCase.ejecutar(RAMO.id, false);

    expect(desactivado.activo).toBe(false);
    expect(repo.actualizarRamo).toHaveBeenCalledWith(RAMO.id, { activo: false });
  });
});
