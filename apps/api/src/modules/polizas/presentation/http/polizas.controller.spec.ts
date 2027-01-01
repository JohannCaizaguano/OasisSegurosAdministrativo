import type { ListarPolizasQuery } from '@oasis/shared';

import type {
  ActualizarPolizaUseCase,
  CambiarEstadoPolizaUseCase,
  CrearPolizaUseCase,
  ListarPolizasUseCase,
  ObtenerPolizaUseCase,
  RenovarPolizaUseCase,
} from '../../application/use-cases/polizas.use-cases';
import { PolizasController } from './polizas.controller';

const RAMO_ID = '44444444-4444-4444-8444-444444444444';
const CLIENTE_ID = '22222222-2222-4222-8222-222222222222';

const QUERY: ListarPolizasQuery = {
  page: 1,
  pageSize: 20,
  ramoId: RAMO_ID,
  clienteId: CLIENTE_ID,
  estado: 'VIGENTE',
  q: 'POL-001',
  orden: 'recientes',
};

function controlador() {
  const listar = { ejecutar: jest.fn().mockResolvedValue({ items: [], total: 0 }) };
  const controller = new PolizasController(
    {} as unknown as CrearPolizaUseCase,
    listar as unknown as ListarPolizasUseCase,
    {} as unknown as ObtenerPolizaUseCase,
    {} as unknown as ActualizarPolizaUseCase,
    {} as unknown as CambiarEstadoPolizaUseCase,
    {} as unknown as RenovarPolizaUseCase,
  );
  return { controller, listar };
}

describe('PolizasController y el filtro de ramo', () => {
  it('la lista entrega el ramo junto con los demás filtros al caso de uso', async () => {
    const { controller, listar } = controlador();

    await controller.listar(QUERY);

    expect(listar.ejecutar).toHaveBeenCalledWith(
      expect.objectContaining({
        ramoId: RAMO_ID,
        clienteId: CLIENTE_ID,
        estado: 'VIGENTE',
        q: 'POL-001',
        pagina: 1,
        porPagina: 20,
      }),
    );
  });

  it('la exportación aplica el mismo filtro de ramo', async () => {
    const { controller, listar } = controlador();

    await controller.exportar(QUERY);

    expect(listar.ejecutar).toHaveBeenCalledWith(
      expect.objectContaining({ ramoId: RAMO_ID, pagina: 1, porPagina: 10_000 }),
    );
  });
});
