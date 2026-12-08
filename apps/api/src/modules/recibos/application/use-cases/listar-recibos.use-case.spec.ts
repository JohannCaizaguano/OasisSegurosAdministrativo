import type { RecibosRepositoryPort } from '../ports/recibos.repository.port';
import { ListarRecibosUseCase } from './listar-recibos.use-case';

function crear() {
  const listar = jest.fn().mockResolvedValue({ items: [], total: 0 });
  const caso = new ListarRecibosUseCase({ listar } as unknown as RecibosRepositoryPort);
  return { caso, listar };
}

describe('ListarRecibosUseCase (HU-10, I-4)', () => {
  it('el estado único sigue funcionando como un solo estado', async () => {
    const { caso, listar } = crear();

    await caso.ejecutar({ estado: 'ANCLADO', pagina: 1, porPagina: 20 });

    expect(listar).toHaveBeenCalledWith({
      estados: ['ANCLADO'],
      pagina: 1,
      porPagina: 20,
    });
  });

  it('varios estados viajan al repositorio y se combinan con los demás filtros', async () => {
    const { caso, listar } = crear();

    await caso.ejecutar({
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      clienteId: 'cliente-1',
      desde: '2026-12-01',
      q: 'POL-1',
      pagina: 2,
      porPagina: 10,
    });

    expect(listar).toHaveBeenCalledWith({
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      clienteId: 'cliente-1',
      desde: '2026-12-01',
      q: 'POL-1',
      pagina: 2,
      porPagina: 10,
    });
  });

  it('une `estado` y `estados` sin duplicados', async () => {
    const { caso, listar } = crear();

    await caso.ejecutar({
      estado: 'ENVIADO',
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      pagina: 1,
      porPagina: 20,
    });

    expect(listar).toHaveBeenCalledWith({
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      pagina: 1,
      porPagina: 20,
    });
  });
});
