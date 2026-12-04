import type { ReciboDelCliente, RecibosRepositoryPort } from '../ports/recibos.repository.port';
import {
  ListarRecibosDeClienteUseCase,
  ObtenerReciboDeClienteUseCase,
} from './recibos-del-cliente.use-cases';

const RECIBO_ID = '11111111-1111-4111-8111-111111111111';
const CLIENTE = '44444444-4444-4444-8444-444444444444';

const RECIBO: ReciboDelCliente = {
  id: RECIBO_ID,
  codigo: 'RC-ABC123ABC123',
  estado: 'ANCLADO',
  idOnchain: `0x${'11'.repeat(32)}`,
  hashRecibo: `0x${'22'.repeat(32)}`,
  txHash: `0x${'aa'.repeat(32)}`,
  creadoEn: '2026-11-01T12:00:00.000Z',
  enviadoEn: '2026-11-01T12:00:10.000Z',
  ancladoEn: '2026-11-01T12:00:20.000Z',
  numeroPoliza: 'POL-1',
  monto: '120.00',
  fechaPago: '2026-11-01',
};

function repositorio(recibo: ReciboDelCliente | null) {
  const listarDelCliente = jest
    .fn()
    .mockResolvedValue({ items: [recibo].filter(Boolean), total: 1 });
  const buscarDelCliente = jest.fn().mockResolvedValue(recibo);
  const repo = { listarDelCliente, buscarDelCliente } as unknown as RecibosRepositoryPort;
  return { repo, listarDelCliente, buscarDelCliente };
}

describe('ListarRecibosDeClienteUseCase (D19)', () => {
  it('lista los recibos del cliente con su clienteId en el filtro', async () => {
    const { repo, listarDelCliente } = repositorio(RECIBO);

    const pagina = await new ListarRecibosDeClienteUseCase(repo).ejecutar(CLIENTE, {
      pagina: 1,
      porPagina: 20,
      estado: 'ANCLADO',
    });

    expect(listarDelCliente).toHaveBeenCalledWith({
      clienteId: CLIENTE,
      estado: 'ANCLADO',
      pagina: 1,
      porPagina: 20,
    });
    expect(pagina.items[0].codigo).toBe('RC-ABC123ABC123');
  });

  it('un usuario sin cliente asociado recibe 403', async () => {
    const { repo } = repositorio(RECIBO);

    await expect(
      new ListarRecibosDeClienteUseCase(repo).ejecutar(undefined, { pagina: 1, porPagina: 20 }),
    ).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
  });
});

describe('ObtenerReciboDeClienteUseCase (D19)', () => {
  it('devuelve el recibo propio', async () => {
    const { repo, buscarDelCliente } = repositorio(RECIBO);

    const recibo = await new ObtenerReciboDeClienteUseCase(repo).ejecutar(RECIBO_ID, CLIENTE);

    expect(buscarDelCliente).toHaveBeenCalledWith(RECIBO_ID, CLIENTE);
    expect(recibo.id).toBe(RECIBO_ID);
  });

  it('el recibo de otro cliente es 404', async () => {
    const { repo } = repositorio(null);

    await expect(
      new ObtenerReciboDeClienteUseCase(repo).ejecutar(RECIBO_ID, 'otro-cliente'),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('un usuario sin cliente asociado recibe 403', async () => {
    const { repo, buscarDelCliente } = repositorio(RECIBO);

    await expect(
      new ObtenerReciboDeClienteUseCase(repo).ejecutar(RECIBO_ID, null),
    ).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
    expect(buscarDelCliente).not.toHaveBeenCalled();
  });
});
