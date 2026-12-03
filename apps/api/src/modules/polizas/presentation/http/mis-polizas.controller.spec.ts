import { miPolizaDetalleSchema, misPolizaSchema } from '@oasis/shared';

import type { UsuarioAutenticado } from '../../../../common/auth/decorators';
import type {
  ListarPolizasDeClienteUseCase,
  ObtenerPolizaDeClienteUseCase,
} from '../../application/use-cases/polizas.use-cases';
import { Poliza, type PropsPoliza } from '../../domain/poliza';
import { MisPolizasController } from './polizas.controller';

const CLIENTE = '44444444-4444-4444-8444-444444444444';

const USUARIO: UsuarioAutenticado = {
  id: 'u-1',
  email: 'cliente@oasis.com',
  rol: 'CLIENTE',
  clienteId: CLIENTE,
  sid: 's',
  debeCambiarContrasena: false,
  politicaPendiente: false,
};

const PROPS: PropsPoliza = {
  id: '11111111-1111-4111-8111-111111111111',
  numero: 'POL-1',
  clienteId: CLIENTE,
  aseguradoraId: '22222222-2222-4222-8222-222222222222',
  ramoId: '33333333-3333-4333-8333-333333333333',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  primaTotal: '518.40',
  saldo: '225.60',
  fechaInicio: '2026-01-01',
  fechaFin: '2027-01-01',
  estado: 'VIGENTE',
  cobertura: 'Muerte accidental',
  condiciones: null,
  tienePagosValidados: true,
  enMora: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  proximaCuota: { numero: 3, valor: '172.80', fechaVencimiento: '2026-12-15' },
  cuotaVencida: { numero: 2, pendiente: '120.00', fechaVencimiento: '2026-11-01' },
};

function controlador(poliza: Poliza = Poliza.reconstituir(PROPS)) {
  const listar = { ejecutar: jest.fn().mockResolvedValue({ items: [poliza], total: 1 }) };
  const obtener = { ejecutar: jest.fn().mockResolvedValue({ poliza, cuotas: [] }) };
  return {
    controller: new MisPolizasController(
      listar as unknown as ListarPolizasDeClienteUseCase,
      obtener as unknown as ObtenerPolizaDeClienteUseCase,
    ),
    listar,
    obtener,
  };
}

describe('MisPolizasController (D25)', () => {
  it('la lista trae la próxima cuota y la vencida', async () => {
    const { controller } = controlador();

    const respuesta = await controller.listar(USUARIO, {
      page: 1,
      pageSize: 20,
      orden: 'recientes',
    });

    expect(respuesta.data[0].proximaCuota).toEqual({
      numero: 3,
      valor: '172.80',
      fechaVencimiento: '2026-12-15',
    });
    expect(respuesta.data[0].cuotaVencida).toEqual({
      numero: 2,
      pendiente: '120.00',
      fechaVencimiento: '2026-11-01',
    });
    expect(misPolizaSchema.safeParse(respuesta.data[0]).success).toBe(true);
  });

  it('el detalle suma las cuotas y pasa el clienteId del usuario al caso de uso', async () => {
    const { controller, obtener } = controlador();

    const detalle = await controller.obtener({ id: PROPS.id }, USUARIO);

    expect(obtener.ejecutar).toHaveBeenCalledWith(PROPS.id, CLIENTE);
    expect(detalle.cuotas).toEqual([]);
    expect(miPolizaDetalleSchema.safeParse(detalle).success).toBe(true);
  });
});
