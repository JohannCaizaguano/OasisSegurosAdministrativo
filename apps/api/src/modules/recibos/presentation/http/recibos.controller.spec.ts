import type { ConfiguracionCadenaPort } from '../../application/ports/configuracion-cadena.port';

import type { AnularReciboUseCase } from '../../application/use-cases/anular-recibo.use-case';
import type { ListarRecibosUseCase } from '../../application/use-cases/listar-recibos.use-case';
import type { ObtenerReciboImprimibleUseCase } from '../../application/use-cases/obtener-recibo-imprimible.use-case';
import type { ObtenerReciboUseCase } from '../../application/use-cases/obtener-recibo.use-case';
import type { ReenviarCorreoReciboUseCase } from '../../application/use-cases/reenviar-correo-recibo.use-case';
import type { ReintentarReciboUseCase } from '../../application/use-cases/reintentar-recibo.use-case';
import { RecibosController } from './recibos.controller';

function crear() {
  const listar = { ejecutar: jest.fn().mockResolvedValue({ items: [], total: 0 }) };
  const controlador = new RecibosController(
    {} as unknown as ObtenerReciboUseCase,
    {} as unknown as ObtenerReciboImprimibleUseCase,
    {} as unknown as AnularReciboUseCase,
    {} as unknown as ReintentarReciboUseCase,
    {} as unknown as ReenviarCorreoReciboUseCase,
    listar as unknown as ListarRecibosUseCase,
    { explorerBaseUrl: 'https://amoy.polygonscan.com' } as ConfiguracionCadenaPort,
  );
  return { controlador, listar };
}

describe('RecibosController.listar (I-4)', () => {
  it('pasa los estados del contrato nuevo al caso de uso', async () => {
    const { controlador, listar } = crear();

    const respuesta = await controlador.listar({
      page: 1,
      pageSize: 20,
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      clienteId: 'cliente-1',
    });

    expect(listar.ejecutar).toHaveBeenCalledWith({
      pagina: 1,
      porPagina: 20,
      estado: undefined,
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      clienteId: 'cliente-1',
      polizaId: undefined,
      desde: undefined,
      hasta: undefined,
      q: undefined,
    });
    expect(respuesta.meta).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  });

  it('mantiene el estado único', async () => {
    const { controlador, listar } = crear();

    await controlador.listar({ page: 1, pageSize: 20, estado: 'ANCLADO' });

    expect(listar.ejecutar).toHaveBeenCalledWith(expect.objectContaining({ estado: 'ANCLADO' }));
  });
});
