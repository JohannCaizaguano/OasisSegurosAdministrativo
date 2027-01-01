import type { EstadoPoliza } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import { Pago, type PropsPago } from '../../domain/pago';
import { CrearPagoUseCase, ListarPagosUseCase, RechazarPagoUseCase } from './pagos.use-cases';

const POLIZA_ID = '11111111-1111-1111-1111-111111111111';

const DATOS_PAGO = {
  polizaId: POLIZA_ID,
  monto: '100.00',
  fechaPago: '2026-10-01',
  metodo: 'TRANSFERENCIA' as const,
  referencia: 'TRX-1',
  registradoPorId: 'operador-1',
};

const RELOJ: ClockPort = { ahora: () => new Date('2026-10-02T15:00:00.000Z') };

function crearDobles(
  estado: EstadoPoliza | null = 'VIGENTE',
  saldo: string | null = '518.40',
  fechaFin = '2026-12-31',
) {
  const pagos: PagosRepositoryPort = {
    crear: jest.fn().mockResolvedValue({}),
    actualizar: jest.fn(),
    listar: jest.fn(),
    buscarPorId: jest.fn(),
    buscarDetalle: jest.fn(),
    polizaPerteneceACliente: jest.fn(),
    validarYCrearRecibo: jest.fn(),
    rechazar: jest.fn(),
    buscarMetodoPago: jest.fn().mockResolvedValue({ id: 'metodo-1', codigo: 'TRANSFERENCIA' }),
    listarMetodosPago: jest.fn(),
    buscarMetodoPagoPorId: jest.fn(),
    buscarMetodoPagoPorCodigoONombre: jest.fn(),
    crearMetodoPago: jest.fn(),
    actualizarMetodoPago: jest.fn(),
    vigenciaPoliza: jest.fn().mockResolvedValue(estado ? { estado, fechaFin } : null),
    saldoPoliza: jest.fn().mockResolvedValue(saldo),
  };
  const cola = { encolar: jest.fn().mockResolvedValue(undefined) };
  const registro = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { pagos, cola, registro, clock: RELOJ };
}

function rechazar(deps: ReturnType<typeof crearDobles>) {
  return new RechazarPagoUseCase(
    deps.pagos,
    deps.cola as unknown as ColaNotificacionesPort,
    deps.registro as unknown as RegistroAplicacion,
  );
}

describe('CrearPagoUseCase (RN-01)', () => {
  it('404 si la póliza no existe (D14)', async () => {
    const deps = crearDobles(null);
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await expect(caso.ejecutar(DATOS_PAGO)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(deps.pagos.buscarMetodoPago).not.toHaveBeenCalled();
    expect(deps.pagos.crear).not.toHaveBeenCalled();
  });

  it('422 POLIZA_NO_VIGENTE si la póliza está VENCIDA (D14)', async () => {
    const deps = crearDobles('VENCIDA');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await expect(caso.ejecutar(DATOS_PAGO)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(deps.pagos.buscarMetodoPago).not.toHaveBeenCalled();
  });

  it('422 POLIZA_NO_VIGENTE si la póliza está CANCELADA (D14)', async () => {
    const deps = crearDobles('CANCELADA');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await expect(caso.ejecutar(DATOS_PAGO)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_NO_VIGENTE' },
    });
  });

  it('422 POLIZA_NO_VIGENTE si la póliza sigue VIGENTE pero su fechaFin es anterior a hoy (HU-66)', async () => {
    const deps = crearDobles('VIGENTE', '518.40', '2026-10-01');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await expect(caso.ejecutar(DATOS_PAGO)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(deps.pagos.crear).not.toHaveBeenCalled();
  });

  it('crea el pago si la póliza vence hoy mismo (fechaFin === hoy)', async () => {
    const deps = crearDobles('VIGENTE', '518.40', '2026-10-02');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await caso.ejecutar(DATOS_PAGO);

    expect(deps.pagos.crear).toHaveBeenCalledTimes(1);
  });

  it('crea el pago con el método resuelto si la póliza está VIGENTE', async () => {
    const deps = crearDobles();
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await caso.ejecutar(DATOS_PAGO);

    expect(deps.pagos.crear).toHaveBeenCalledWith({
      polizaId: POLIZA_ID,
      monto: '100.00',
      fechaPago: '2026-10-01',
      referencia: 'TRX-1',
      registradoPorId: 'operador-1',
      metodoPagoId: 'metodo-1',
    });
  });
});

describe('CrearPagoUseCase (RN-02, D7)', () => {
  it('422 MONTO_SUPERA_SALDO con el saldo si el monto lo supera', async () => {
    const deps = crearDobles('VIGENTE', '518.40');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await expect(caso.ejecutar({ ...DATOS_PAGO, monto: '518.41' })).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'monto', motivo: 'MONTO_SUPERA_SALDO', saldo: '518.40' },
    });
    expect(deps.pagos.crear).not.toHaveBeenCalled();
  });

  it('acepta un monto exactamente igual al saldo', async () => {
    const deps = crearDobles('VIGENTE', '518.40');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await caso.ejecutar({ ...DATOS_PAGO, monto: '518.4' });

    expect(deps.pagos.crear).toHaveBeenCalledTimes(1);
  });

  it('exige RN-01 antes que RN-02', async () => {
    const deps = crearDobles('VENCIDA');
    const caso = new CrearPagoUseCase(deps.pagos, deps.clock);

    await expect(caso.ejecutar(DATOS_PAGO)).rejects.toMatchObject({
      detalles: { motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(deps.pagos.saldoPoliza).not.toHaveBeenCalled();
  });
});

function pagoEn(estado: PropsPago['estado'], extra: Partial<PropsPago> = {}): Pago {
  return Pago.reconstituir({
    id: '22222222-2222-2222-2222-222222222222',
    polizaId: POLIZA_ID,
    monto: '100.00',
    fechaPago: '2026-10-01',
    metodoPagoId: 'metodo-1',
    metodo: 'TRANSFERENCIA',
    referencia: 'TRX-1',
    estado,
    registradoPorId: null,
    validadoPorId: null,
    validadoEn: null,
    rechazadoPorId: null,
    rechazadoEn: null,
    motivoRechazo: null,
    nota: null,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    numeroPoliza: 'VEH-2026-02001',
    clienteEmail: 'ana@example.com',
    clienteNombre: 'Ana Pérez',
    ...extra,
  });
}

describe('RechazarPagoUseCase (HU-19)', () => {
  it('rechaza un pago REGISTRADO con el autor y la fecha del rechazo', async () => {
    const deps = crearDobles();
    jest.mocked(deps.pagos.buscarPorId).mockResolvedValue(pagoEn('REGISTRADO'));
    jest.mocked(deps.pagos.rechazar).mockResolvedValue(pagoEn('RECHAZADO'));
    const cuando = new Date('2026-10-02T10:00:00.000Z');

    await rechazar(deps).ejecutar('p1', 'operador-1', cuando, 'Pago duplicado');

    expect(deps.pagos.rechazar).toHaveBeenCalledWith('p1', 'operador-1', cuando, 'Pago duplicado');
  });

  it.each(['VALIDADO', 'RECHAZADO'] as const)(
    '422 si el pago ya está %s (final)',
    async (estado) => {
      const deps = crearDobles();
      jest.mocked(deps.pagos.buscarPorId).mockResolvedValue(pagoEn(estado));

      await expect(
        rechazar(deps).ejecutar('p1', 'u', new Date(), 'Pago duplicado'),
      ).rejects.toMatchObject({ codigo: 'REGLA_NEGOCIO' });
      expect(deps.pagos.rechazar).not.toHaveBeenCalled();
      expect(deps.cola.encolar).not.toHaveBeenCalled();
    },
  );
});

describe('RechazarPagoUseCase: aviso al cliente (HU-39, D16)', () => {
  it('encola pago-rechazado con la póliza, el monto y el motivo', async () => {
    const deps = crearDobles();
    jest.mocked(deps.pagos.buscarPorId).mockResolvedValue(pagoEn('REGISTRADO'));
    jest.mocked(deps.pagos.rechazar).mockResolvedValue(pagoEn('RECHAZADO'));

    await rechazar(deps).ejecutar('p1', 'operador-1', new Date('2026-10-02'), 'Pago duplicado');

    expect(deps.cola.encolar).toHaveBeenCalledWith({
      plantilla: 'pago-rechazado',
      para: 'ana@example.com',
      datos: {
        nombre: 'Ana Pérez',
        numeroPoliza: 'VEH-2026-02001',
        monto: '100.00',
        fechaPago: '01/10/2026',
        motivo: 'Pago duplicado',
      },
    });
  });

  it('sin correo del cliente no encola y lo registra como info', async () => {
    const deps = crearDobles();
    const sinCorreo = pagoEn('RECHAZADO', { clienteEmail: null });
    jest
      .mocked(deps.pagos.buscarPorId)
      .mockResolvedValue(pagoEn('REGISTRADO', { clienteEmail: null }));
    jest.mocked(deps.pagos.rechazar).mockResolvedValue(sinCorreo);

    await rechazar(deps).ejecutar('p1', 'operador-1', new Date(), 'Pago duplicado');

    expect(deps.cola.encolar).not.toHaveBeenCalled();
    expect(deps.registro.info).toHaveBeenCalledWith(
      expect.objectContaining({ motivo: 'SIN_CORREO' }),
      expect.any(String),
    );
  });

  it('si la cola falla registra el error y el rechazo sigue siendo exitoso', async () => {
    const deps = crearDobles();
    jest.mocked(deps.pagos.buscarPorId).mockResolvedValue(pagoEn('REGISTRADO'));
    jest.mocked(deps.pagos.rechazar).mockResolvedValue(pagoEn('RECHAZADO'));
    deps.cola.encolar.mockRejectedValue(new Error('Redis caído'));

    await expect(
      rechazar(deps).ejecutar('p1', 'operador-1', new Date(), 'Pago duplicado'),
    ).resolves.toBeDefined();
    expect(deps.registro.error).toHaveBeenCalled();
    expect(deps.registro.info).not.toHaveBeenCalled();
  });
});

describe('ListarPagosUseCase (HU-20, D15)', () => {
  it('pide al repositorio los pagos por validar primero', async () => {
    const { pagos } = crearDobles();
    jest.mocked(pagos.listar).mockResolvedValue({ items: [], total: 0 });

    await new ListarPagosUseCase(pagos).ejecutar({ pagina: 1, porPagina: 20 });

    expect(pagos.listar).toHaveBeenCalledWith({
      pagina: 1,
      porPagina: 20,
      porValidarPrimero: true,
    });
  });
});
