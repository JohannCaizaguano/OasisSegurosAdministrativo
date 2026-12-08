import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { DatosCorreoRecibo, RecibosRepositoryPort } from '../ports/recibos.repository.port';
import { ReenviarCorreoReciboUseCase } from './reenviar-correo-recibo.use-case';

const DATOS_BASE: DatosCorreoRecibo = {
  id: '11111111-1111-4111-8111-111111111111',
  codigo: 'RC-ABCDEF123456',
  anonimizadoEn: null,
  estadoPago: 'VALIDADO',
  monto: '250.00',
  fechaPago: '2026-12-01',
  numeroPoliza: 'POL-2026-00001',
  clienteNombre: 'María Pérez',
  clienteEmail: 'maria@example.com',
};

describe('ReenviarCorreoReciboUseCase (HU-74)', () => {
  const crearMocks = () => ({
    recibos: {
      buscarDatosCorreo: jest.fn(),
    } as unknown as jest.Mocked<RecibosRepositoryPort>,
    cola: {
      encolar: jest.fn(),
    } as jest.Mocked<ColaNotificacionesPort>,
  });

  it('reencola el correo pago-validado y devuelve correoEnviado: true', async () => {
    const { recibos, cola } = crearMocks();
    recibos.buscarDatosCorreo.mockResolvedValue(DATOS_BASE);

    const caso = new ReenviarCorreoReciboUseCase(recibos, cola);
    const res = await caso.ejecutar(DATOS_BASE.id);

    expect(res).toEqual({ correoEnviado: true });
    expect(cola.encolar).toHaveBeenCalledWith(
      expect.objectContaining({
        plantilla: 'pago-validado',
        para: 'maria@example.com',
        datos: expect.objectContaining({
          codigoRecibo: 'RC-ABCDEF123456',
          numeroPoliza: 'POL-2026-00001',
          monto: '250.00',
        }),
      }),
    );
  });

  it('responde 404 si el recibo no existe', async () => {
    const { recibos, cola } = crearMocks();
    recibos.buscarDatosCorreo.mockResolvedValue(null);

    const caso = new ReenviarCorreoReciboUseCase(recibos, cola);
    await expect(caso.ejecutar('no-existe')).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('rechaza con 422 si el recibo está anonimizado', async () => {
    const { recibos, cola } = crearMocks();
    recibos.buscarDatosCorreo.mockResolvedValue({
      ...DATOS_BASE,
      anonimizadoEn: '2026-12-05T10:00:00.000Z',
    });

    const caso = new ReenviarCorreoReciboUseCase(recibos, cola);
    await expect(caso.ejecutar(DATOS_BASE.id)).rejects.toBeInstanceOf(ReglaNegocioError);
    expect(cola.encolar).not.toHaveBeenCalled();
  });

  it('rechaza con 422 si el pago asociado no está VALIDADO', async () => {
    const { recibos, cola } = crearMocks();
    recibos.buscarDatosCorreo.mockResolvedValue({
      ...DATOS_BASE,
      estadoPago: 'ANULADO',
    });

    const caso = new ReenviarCorreoReciboUseCase(recibos, cola);
    await expect(caso.ejecutar(DATOS_BASE.id)).rejects.toBeInstanceOf(ReglaNegocioError);
    expect(cola.encolar).not.toHaveBeenCalled();
  });

  it('devuelve correoEnviado: false si el cliente no tiene correo', async () => {
    const { recibos, cola } = crearMocks();
    recibos.buscarDatosCorreo.mockResolvedValue({
      ...DATOS_BASE,
      clienteEmail: '',
    });

    const caso = new ReenviarCorreoReciboUseCase(recibos, cola);
    const res = await caso.ejecutar(DATOS_BASE.id);

    expect(res).toEqual({ correoEnviado: false });
    expect(cola.encolar).not.toHaveBeenCalled();
  });
});
