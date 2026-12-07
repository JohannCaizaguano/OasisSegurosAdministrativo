import type { EstadoPoliza } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { ColaAnclajePort } from '../../../recibos/application/ports/cola-anclaje.port';
import type { EmitirReciboUseCase } from '../../../recibos/application/use-cases/emitir-recibo.use-case';
import { Pago, type PropsPago } from '../../domain/pago';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import { ValidarPagoUseCase } from './validar-pago.use-case';

const AHORA = new Date('2026-10-02T15:00:00.000Z');

const PROPS: PropsPago = {
  id: '22222222-2222-2222-2222-222222222222',
  polizaId: '11111111-1111-1111-1111-111111111111',
  numeroPoliza: 'POL-1',
  monto: '100.00',
  fechaPago: '2026-10-01',
  metodoPagoId: 'metodo-1',
  metodo: 'TRANSFERENCIA',
  referencia: null,
  estado: 'REGISTRADO',
  registradoPorId: null,
  validadoPorId: null,
  validadoEn: null,
  rechazadoPorId: null,
  rechazadoEn: null,
  motivoRechazo: null,
  nota: null,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  clienteEmail: 'cliente@oasis.com',
  clienteNombre: 'Ana Pérez',
};
const PAGO = Pago.reconstituir(PROPS);
const RECIBO = { id: 'recibo-1', codigo: 'REC-1' };

function crearDobles(
  estadoPoliza: EstadoPoliza,
  saldo = '380.50',
  pago: Pago = PAGO,
  fechaFin = '2026-12-31',
) {
  const pagos = {
    buscarPorId: jest.fn().mockResolvedValue(pago),
    vigenciaPoliza: jest.fn().mockResolvedValue({ estado: estadoPoliza, fechaFin }),
    saldoPoliza: jest.fn().mockResolvedValue(saldo),
    validarYCrearRecibo: jest.fn().mockResolvedValue({ pago: PAGO, recibo: RECIBO }),
  };
  const emitir = { ejecutar: jest.fn().mockReturnValue({}) };
  const cola = { encolarAnclaje: jest.fn().mockResolvedValue(undefined) };
  const notificaciones = { encolar: jest.fn().mockResolvedValue(undefined) };
  const registro = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const clock: ClockPort = { ahora: () => AHORA };
  const caso = new ValidarPagoUseCase(
    pagos as unknown as PagosRepositoryPort,
    emitir as unknown as EmitirReciboUseCase,
    cola as unknown as ColaAnclajePort,
    clock,
    notificaciones as unknown as ColaNotificacionesPort,
    registro as unknown as RegistroAplicacion,
  );
  return { caso, pagos, emitir, cola, notificaciones, registro };
}

describe('ValidarPagoUseCase (RN-01 al validar)', () => {
  it('rechaza validar un pago de una póliza que ya no está vigente', async () => {
    const { caso, pagos, cola, notificaciones } = crearDobles('CANCELADA');

    await expect(caso.ejecutar(PAGO.id, 'usuario-1')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(pagos.validarYCrearRecibo).not.toHaveBeenCalled();
    expect(cola.encolarAnclaje).not.toHaveBeenCalled();
    expect(notificaciones.encolar).not.toHaveBeenCalled();
  });

  it('rechaza validar si la póliza sigue VIGENTE pero su fechaFin ya venció antes de hoy (HU-66)', async () => {
    const { caso, pagos, cola } = crearDobles('VIGENTE', '380.50', PAGO, '2026-10-01');

    await expect(caso.ejecutar(PAGO.id, 'usuario-1')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(pagos.validarYCrearRecibo).not.toHaveBeenCalled();
    expect(cola.encolarAnclaje).not.toHaveBeenCalled();
  });

  it('valida y encola el anclaje si la póliza sigue vigente', async () => {
    const { caso, pagos, emitir, cola } = crearDobles('VIGENTE');

    const resultado = await caso.ejecutar(PAGO.id, 'usuario-1');

    expect(emitir.ejecutar).toHaveBeenCalledWith(
      expect.objectContaining({ pagoId: PAGO.id, emitidoEn: AHORA }),
    );
    expect(pagos.validarYCrearRecibo).toHaveBeenCalledWith(
      expect.objectContaining({ pagoId: PAGO.id, validadoPorId: 'usuario-1', validadoEn: AHORA }),
    );
    expect(pagos.validarYCrearRecibo).toHaveBeenCalledTimes(1);
    expect(cola.encolarAnclaje).toHaveBeenCalledWith('recibo-1');
    expect(resultado.recibo.id).toBe('recibo-1');
  });
});

describe('ValidarPagoUseCase (RN-02 y RN-03 al validar)', () => {
  it('422 MONTO_SUPERA_SALDO si otro pago validado antes dejó la póliza sin saldo', async () => {
    const { caso, pagos, cola } = crearDobles('VIGENTE', '50.00');

    await expect(caso.ejecutar(PAGO.id, 'usuario-1')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'monto', motivo: 'MONTO_SUPERA_SALDO', saldo: '50.00' },
    });
    expect(pagos.validarYCrearRecibo).not.toHaveBeenCalled();
    expect(cola.encolarAnclaje).not.toHaveBeenCalled();
  });

  it('valida un pago cuyo monto es exactamente el saldo', async () => {
    const { caso, pagos } = crearDobles('VIGENTE', '100.00');

    await caso.ejecutar(PAGO.id, 'usuario-1');

    expect(pagos.validarYCrearRecibo).toHaveBeenCalledTimes(1);
  });

  it.each(['VALIDADO', 'RECHAZADO'] as const)('422 si el pago está %s (RN-03)', async (estado) => {
    const pago = Pago.reconstituir({ ...PROPS, estado });
    const { caso, pagos } = crearDobles('VIGENTE', '380.50', pago);

    await expect(caso.ejecutar(PAGO.id, 'usuario-1')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
    });
    expect(pagos.vigenciaPoliza).not.toHaveBeenCalled();
    expect(pagos.validarYCrearRecibo).not.toHaveBeenCalled();
  });
});

describe('ValidarPagoUseCase y el aviso al cliente (D16)', () => {
  it('encola el correo pago-validado después del commit', async () => {
    const { caso, notificaciones } = crearDobles('VIGENTE');

    await caso.ejecutar(PAGO.id, 'usuario-1');

    expect(notificaciones.encolar).toHaveBeenCalledWith({
      plantilla: 'pago-validado',
      para: 'cliente@oasis.com',
      datos: {
        nombre: 'Ana Pérez',
        numeroPoliza: 'POL-1',
        monto: '100.00',
        fechaPago: '01/10/2026',
        codigoRecibo: 'REC-1',
      },
    });
  });

  it('un fallo de la cola de correo no rompe la validación', async () => {
    const { caso, notificaciones, registro } = crearDobles('VIGENTE');
    notificaciones.encolar.mockRejectedValue(new Error('Redis no responde'));

    const resultado = await caso.ejecutar(PAGO.id, 'usuario-1');

    expect(resultado.recibo.id).toBe('recibo-1');
    expect(registro.error).toHaveBeenCalled();
  });

  it('sin correo del cliente no encola y lo registra como info', async () => {
    const pago = Pago.reconstituir({ ...PROPS, clienteEmail: null });
    const { caso, notificaciones, registro } = crearDobles('VIGENTE', '380.50', pago);

    await caso.ejecutar(PAGO.id, 'usuario-1');

    expect(notificaciones.encolar).not.toHaveBeenCalled();
    expect(registro.info).toHaveBeenCalledWith(
      expect.objectContaining({ motivo: 'SIN_CORREO' }),
      expect.any(String),
    );
  });
});
