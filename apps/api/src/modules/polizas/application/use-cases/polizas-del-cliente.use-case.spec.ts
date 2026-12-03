import type { PropsPoliza } from '../../domain/poliza';
import { Poliza } from '../../domain/poliza';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';
import { ListarPolizasDeClienteUseCase, ObtenerPolizaDeClienteUseCase } from './polizas.use-cases';

const CLIENTE = '44444444-4444-4444-8444-444444444444';

const PROPS: PropsPoliza = {
  id: '11111111-1111-4111-8111-111111111111',
  numero: 'POL-1',
  clienteId: CLIENTE,
  aseguradoraId: '22222222-2222-4222-8222-222222222222',
  ramoId: '33333333-3333-4333-8333-333333333333',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  primaTotal: '518.40',
  saldo: '398.40',
  fechaInicio: '2026-01-01',
  fechaFin: '2027-01-01',
  estado: 'VIGENTE',
  cobertura: null,
  condiciones: null,
  tienePagosValidados: true,
  enMora: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function repositorio(poliza: Poliza | null) {
  const listar = jest.fn().mockResolvedValue({ items: [], total: 0 });
  const buscarPorId = jest.fn().mockResolvedValue(poliza);
  const listarCuotas = jest.fn().mockResolvedValue([]);
  return {
    listar,
    buscarPorId,
    listarCuotas,
    repo: { listar, buscarPorId, listarCuotas } as unknown as PolizasRepositoryPort,
  };
}

describe('ListarPolizasDeClienteUseCase (D25)', () => {
  it('filtra por el cliente y pide las cuotas en la misma consulta', async () => {
    const { repo, listar } = repositorio(null);

    await new ListarPolizasDeClienteUseCase(repo).ejecutar(CLIENTE, {
      pagina: 1,
      porPagina: 20,
      orden: 'recientes',
    });

    expect(listar).toHaveBeenCalledWith({
      clienteId: CLIENTE,
      conCuotas: true,
      pagina: 1,
      porPagina: 20,
      orden: 'recientes',
    });
  });

  it('un usuario sin cliente asociado recibe 403', async () => {
    const { repo } = repositorio(null);

    await expect(
      new ListarPolizasDeClienteUseCase(repo).ejecutar(null, {
        pagina: 1,
        porPagina: 20,
        orden: 'recientes',
      }),
    ).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
  });
});

describe('ObtenerPolizaDeClienteUseCase (D19)', () => {
  it('devuelve la póliza con sus cuotas, buscando por cliente en el where', async () => {
    const { repo, buscarPorId, listarCuotas } = repositorio(Poliza.reconstituir(PROPS));

    const { poliza, cuotas } = await new ObtenerPolizaDeClienteUseCase(repo).ejecutar(
      PROPS.id,
      CLIENTE,
    );

    expect(buscarPorId).toHaveBeenCalledWith(PROPS.id, { clienteId: CLIENTE, conCuotas: true });
    expect(poliza.id).toBe(PROPS.id);
    expect(cuotas).toEqual([]);
    expect(listarCuotas).toHaveBeenCalledWith(PROPS.id);
  });

  it('la póliza de otro cliente es 404 y no se consultan sus cuotas', async () => {
    const { repo, listarCuotas } = repositorio(null);

    await expect(
      new ObtenerPolizaDeClienteUseCase(repo).ejecutar(PROPS.id, 'otro-cliente'),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(listarCuotas).not.toHaveBeenCalled();
  });

  it('un usuario sin cliente asociado recibe 403', async () => {
    const { repo } = repositorio(Poliza.reconstituir(PROPS));

    await expect(
      new ObtenerPolizaDeClienteUseCase(repo).ejecutar(PROPS.id, null),
    ).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
  });
});
