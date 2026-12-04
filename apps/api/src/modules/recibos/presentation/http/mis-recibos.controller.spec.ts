import { miReciboSchema } from '@oasis/shared';

import type { UsuarioAutenticado } from '../../../../common/auth/decorators';
import type { ObtenerReciboImprimibleUseCase } from '../../application/use-cases/obtener-recibo-imprimible.use-case';
import type { ReciboDelCliente } from '../../application/ports/recibos.repository.port';
import type {
  ListarRecibosDeClienteUseCase,
  ObtenerReciboDeClienteUseCase,
} from '../../application/use-cases/recibos-del-cliente.use-cases';
import { MisRecibosController } from './mis-recibos.controller';

const CLIENTE = '44444444-4444-4444-8444-444444444444';
const RECIBO_ID = '11111111-1111-4111-8111-111111111111';

const USUARIO: UsuarioAutenticado = {
  id: 'u-1',
  email: 'cliente@oasis.com',
  rol: 'CLIENTE',
  clienteId: CLIENTE,
  sid: 's',
  debeCambiarContrasena: false,
  politicaPendiente: false,
};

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

function controlador() {
  const listar = { ejecutar: jest.fn().mockResolvedValue({ items: [RECIBO], total: 1 }) };
  const obtener = { ejecutar: jest.fn().mockResolvedValue(RECIBO) };
  return {
    controller: new MisRecibosController(
      {} as unknown as ObtenerReciboImprimibleUseCase,
      listar as unknown as ListarRecibosDeClienteUseCase,
      obtener as unknown as ObtenerReciboDeClienteUseCase,
    ),
    listar,
    obtener,
  };
}

describe('MisRecibosController (D19)', () => {
  it('el listado devuelve los recibos del cliente con su paginación', async () => {
    const { controller, listar } = controlador();

    const respuesta = await controller.listar(USUARIO, { page: 1, pageSize: 20 });

    expect(listar.ejecutar).toHaveBeenCalledWith(CLIENTE, { pagina: 1, porPagina: 20 });
    expect(respuesta.meta.total).toBe(1);
    expect(miReciboSchema.safeParse(respuesta.data[0]).success).toBe(true);
  });

  it('el detalle valida contra el contrato estricto del portal y pasa el clienteId', async () => {
    const { controller, obtener } = controlador();

    const recibo = await controller.obtener({ id: RECIBO_ID }, USUARIO);

    expect(obtener.ejecutar).toHaveBeenCalledWith(RECIBO_ID, CLIENTE);
    expect(miReciboSchema.safeParse(recibo).success).toBe(true);
    expect(recibo).not.toHaveProperty('sal');
    expect(recibo).not.toHaveProperty('payloadCanonico');
    expect(recibo).not.toHaveProperty('motivoAnulacion');
  });
});
