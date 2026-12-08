import type { MetodoPagoDetalle } from '@oasis/shared';

import { ConflictoError, NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import {
  ActualizarMetodoPagoUseCase,
  CambiarEstadoMetodoPagoUseCase,
  CrearMetodoPagoUseCase,
  ListarMetodosPagoUseCase,
} from './metodos-pago.use-cases';

const METODO: MetodoPagoDetalle = {
  id: '22222222-2222-4222-8222-222222222222',
  codigo: 'CHEQUE',
  nombre: 'Cheque',
  activo: true,
  enUso: false,
  createdAt: '2026-12-07T00:00:00.000Z',
  updatedAt: '2026-12-07T00:00:00.000Z',
};

function crearRepo(): jest.Mocked<
  Pick<
    PagosRepositoryPort,
    | 'listarMetodosPago'
    | 'buscarMetodoPagoPorId'
    | 'buscarMetodoPagoPorCodigoONombre'
    | 'crearMetodoPago'
    | 'actualizarMetodoPago'
  >
> {
  return {
    listarMetodosPago: jest.fn().mockResolvedValue([METODO]),
    buscarMetodoPagoPorId: jest.fn().mockResolvedValue(METODO),
    buscarMetodoPagoPorCodigoONombre: jest.fn().mockResolvedValue(null),
    crearMetodoPago: jest.fn().mockResolvedValue(METODO),
    actualizarMetodoPago: jest.fn().mockResolvedValue(METODO),
  };
}

describe('Casos de uso de catálogo de métodos de pago (HU-46)', () => {
  it('lista métodos de pago filtrando por activos o incluyendo inactivos', async () => {
    const repo = crearRepo();
    const useCase = new ListarMetodosPagoUseCase(repo as unknown as PagosRepositoryPort);

    const resultado = await useCase.ejecutar(false);

    expect(resultado).toEqual([METODO]);
    expect(repo.listarMetodosPago).toHaveBeenCalledWith(false);
  });

  it('crea un método de pago nuevo', async () => {
    const repo = crearRepo();
    const useCase = new CrearMetodoPagoUseCase(repo as unknown as PagosRepositoryPort);

    const creado = await useCase.ejecutar({ codigo: 'CHEQUE', nombre: 'Cheque' });

    expect(creado).toEqual(METODO);
    expect(repo.crearMetodoPago).toHaveBeenCalledWith({ codigo: 'CHEQUE', nombre: 'Cheque' });
  });

  it('rechaza crear un método de pago con nombre duplicado (409)', async () => {
    const repo = crearRepo();
    repo.buscarMetodoPagoPorCodigoONombre.mockResolvedValue({ ...METODO, codigo: 'OTRO' });
    const useCase = new CrearMetodoPagoUseCase(repo as unknown as PagosRepositoryPort);

    await expect(useCase.ejecutar({ codigo: 'CHEQUE', nombre: 'Cheque' })).rejects.toThrow(
      ConflictoError,
    );
  });

  it('rechaza actualizar un método inexistente (404)', async () => {
    const repo = crearRepo();
    repo.buscarMetodoPagoPorId.mockResolvedValue(null);
    const useCase = new ActualizarMetodoPagoUseCase(repo as unknown as PagosRepositoryPort);

    await expect(useCase.ejecutar(METODO.id, { nombre: 'Cheque Certificado' })).rejects.toThrow(
      NoEncontradoError,
    );
  });

  it('desactiva un método de pago en uso sin eliminarlo (RN-09)', async () => {
    const repo = crearRepo();
    repo.buscarMetodoPagoPorId.mockResolvedValue({ ...METODO, enUso: true });
    repo.actualizarMetodoPago.mockResolvedValue({ ...METODO, activo: false, enUso: true });
    const useCase = new CambiarEstadoMetodoPagoUseCase(repo as unknown as PagosRepositoryPort);

    const res = await useCase.ejecutar(METODO.id, false);

    expect(res.activo).toBe(false);
    expect(repo.actualizarMetodoPago).toHaveBeenCalledWith(METODO.id, { activo: false });
  });
});
