import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import { ListarPagosDeClienteUseCase } from './listar-pagos-de-cliente.use-case';

function crearRepo(): PagosRepositoryPort {
  return {
    crear: jest.fn(),
    actualizar: jest.fn(),
    listar: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    buscarPorId: jest.fn(),
    buscarDetalle: jest.fn(),
    polizaPerteneceACliente: jest.fn(),
    validarYCrearRecibo: jest.fn(),
    rechazar: jest.fn(),
    buscarMetodoPago: jest.fn(),
    listarMetodosPago: jest.fn(),
    buscarMetodoPagoPorId: jest.fn(),
    buscarMetodoPagoPorCodigoONombre: jest.fn(),
    crearMetodoPago: jest.fn(),
    actualizarMetodoPago: jest.fn(),
    vigenciaPoliza: jest.fn(),
    saldoPoliza: jest.fn(),
  };
}

describe('ListarPagosDeClienteUseCase', () => {
  it('sin clienteId lanza ProhibidoError', () => {
    const caso = new ListarPagosDeClienteUseCase(crearRepo());

    expect(() => caso.ejecutar(null, { pagina: 1, porPagina: 20 })).toThrow(
      expect.objectContaining({ codigo: 'PROHIBIDO' }),
    );
    expect(() => caso.ejecutar(undefined, { pagina: 1, porPagina: 20 })).toThrow(
      expect.objectContaining({ codigo: 'PROHIBIDO' }),
    );
  });

  it('filtra por el clienteId del usuario', async () => {
    const repo = crearRepo();
    const caso = new ListarPagosDeClienteUseCase(repo);

    await caso.ejecutar('cliente-1', { pagina: 1, porPagina: 20, estado: 'VALIDADO' });

    expect(repo.listar).toHaveBeenCalledWith({
      pagina: 1,
      porPagina: 20,
      estado: 'VALIDADO',
      clienteId: 'cliente-1',
      conRecibo: true,
    });
  });

  it('el portal conserva el orden por fecha: no pide los pagos por validar primero (HU-19)', async () => {
    const repo = crearRepo();

    await new ListarPagosDeClienteUseCase(repo).ejecutar('c1', { pagina: 1, porPagina: 20 });

    expect(jest.mocked(repo.listar).mock.calls[0]?.[0].porValidarPrimero).toBeUndefined();
  });
});
