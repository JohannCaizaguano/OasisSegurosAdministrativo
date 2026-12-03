import type { DetallePago, PagosRepositoryPort } from '../ports/pagos.repository.port';
import { ObtenerPagoDeClienteUseCase } from './obtener-pago-de-cliente.use-case';

const PAGO_ID = '11111111-1111-4111-8111-111111111111';
const CLIENTE = '44444444-4444-4444-8444-444444444444';

const DETALLE = {
  pago: { id: PAGO_ID },
  aplicaciones: [{ cuotaNumero: 1, monto: '120.00' }],
} as unknown as DetallePago;

function crear(detalle: DetallePago | null) {
  const buscarDetalle = jest.fn().mockResolvedValue(detalle);
  const repo = { buscarDetalle } as unknown as PagosRepositoryPort;
  return { caso: new ObtenerPagoDeClienteUseCase(repo), buscarDetalle };
}

describe('ObtenerPagoDeClienteUseCase (D19)', () => {
  it('busca el pago con el cliente en el where de la consulta', async () => {
    const { caso, buscarDetalle } = crear(DETALLE);

    const detalle = await caso.ejecutar(PAGO_ID, CLIENTE);

    expect(buscarDetalle).toHaveBeenCalledWith(PAGO_ID, CLIENTE);
    expect(detalle.aplicaciones).toEqual([{ cuotaNumero: 1, monto: '120.00' }]);
  });

  it('el pago de otro cliente es 404', async () => {
    const { caso } = crear(null);

    await expect(caso.ejecutar(PAGO_ID, 'otro-cliente')).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });

  it('un usuario sin cliente asociado recibe 403 y no consulta', async () => {
    const { caso, buscarDetalle } = crear(DETALLE);

    await expect(caso.ejecutar(PAGO_ID, null)).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
    expect(buscarDetalle).not.toHaveBeenCalled();
  });
});
