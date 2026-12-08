import {
  ConflictoError,
  NoEncontradoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import { Pago } from '../../domain/pago';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import { ActualizarPagoUseCase } from './actualizar-pago.use-case';

function crearPagoDePrueba(estado: Pago['estado'] = 'REGISTRADO'): Pago {
  return Pago.reconstituir({
    id: '11111111-1111-4111-8111-111111111111',
    polizaId: '22222222-2222-4222-8222-222222222222',
    numeroPoliza: 'POL-2026-00001',
    monto: '100.00',
    fechaPago: '2026-12-01',
    metodoPagoId: '33333333-3333-4333-8333-333333333333',
    metodo: 'TRANSFERENCIA',
    referencia: 'REF-001',
    estado,
    registradoPorId: '44444444-4444-4444-8444-444444444444',
    validadoPorId: null,
    validadoEn: null,
    rechazadoPorId: null,
    rechazadoEn: null,
    motivoRechazo: null,
    nota: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
}

function crearRepoMock(): jest.Mocked<PagosRepositoryPort> {
  return {
    crear: jest.fn(),
    actualizar: jest.fn(),
    listar: jest.fn(),
    buscarPorId: jest.fn(),
    buscarDetalle: jest.fn(),
    validarYCrearRecibo: jest.fn(),
    rechazar: jest.fn(),
    buscarMetodoPago: jest.fn(),
    listarMetodosPago: jest.fn(),
    buscarMetodoPagoPorId: jest.fn(),
    buscarMetodoPagoPorCodigoONombre: jest.fn(),
    crearMetodoPago: jest.fn(),
    actualizarMetodoPago: jest.fn(),
    vigenciaPoliza: jest.fn(),
    saldoPoliza: jest.fn(),
    polizaPerteneceACliente: jest.fn(),
  };
}

describe('ActualizarPagoUseCase (HU-72)', () => {
  const clock = { ahora: () => new Date('2026-12-07T15:00:00.000Z') };

  it('actualiza un pago REGISTRADO cuando la póliza está vigente y el monto cabe en el saldo', async () => {
    const repo = crearRepoMock();
    const pago = crearPagoDePrueba('REGISTRADO');
    const actualizado = crearPagoDePrueba('REGISTRADO');
    repo.buscarPorId.mockResolvedValue(pago);
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('500.00');
    repo.actualizar.mockResolvedValue(actualizado);

    const caso = new ActualizarPagoUseCase(repo, clock);
    const resultado = await caso.ejecutar(pago.id, { monto: '150.00', referencia: 'REF-002' });

    expect(resultado).toBe(actualizado);
    expect(repo.actualizar).toHaveBeenCalledWith(pago.id, {
      monto: '150.00',
      referencia: 'REF-002',
    });
  });

  it('rechaza con 404 si el pago no existe', async () => {
    const repo = crearRepoMock();
    repo.buscarPorId.mockResolvedValue(null);

    const caso = new ActualizarPagoUseCase(repo, clock);
    await expect(caso.ejecutar('no-existe', { monto: '50.00' })).rejects.toBeInstanceOf(
      NoEncontradoError,
    );
  });

  it('rechaza con 422 (RN-03) si el pago ya fue VALIDADO o RECHAZADO', async () => {
    const repo = crearRepoMock();
    repo.buscarPorId.mockResolvedValue(crearPagoDePrueba('VALIDADO'));

    const caso = new ActualizarPagoUseCase(repo, clock);
    await expect(
      caso.ejecutar('11111111-1111-4111-8111-111111111111', { monto: '50.00' }),
    ).rejects.toThrow(ReglaNegocioError);
    expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it('rechaza con 422 (RN-01) si la póliza ya no está vigente', async () => {
    const repo = crearRepoMock();
    repo.buscarPorId.mockResolvedValue(crearPagoDePrueba('REGISTRADO'));
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VENCIDA', fechaFin: '2026-11-30' });

    const caso = new ActualizarPagoUseCase(repo, clock);
    await expect(
      caso.ejecutar('11111111-1111-4111-8111-111111111111', { monto: '50.00' }),
    ).rejects.toThrow(ReglaNegocioError);
  });

  it('rechaza con 422 (RN-02) si el nuevo monto supera el saldo pendiente', async () => {
    const repo = crearRepoMock();
    repo.buscarPorId.mockResolvedValue(crearPagoDePrueba('REGISTRADO'));
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('80.00');

    const caso = new ActualizarPagoUseCase(repo, clock);
    await expect(
      caso.ejecutar('11111111-1111-4111-8111-111111111111', { monto: '100.00' }),
    ).rejects.toThrow(ReglaNegocioError);
  });

  it('rechaza si el método de pago indicado no existe o está inactivo', async () => {
    const repo = crearRepoMock();
    repo.buscarPorId.mockResolvedValue(crearPagoDePrueba('REGISTRADO'));
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('500.00');
    repo.buscarMetodoPagoPorId.mockResolvedValue({
      id: '99999999-9999-4999-8999-999999999999',
      codigo: 'OTRO',
      nombre: 'Inactivo',
      activo: false,
      enUso: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const caso = new ActualizarPagoUseCase(repo, clock);
    await expect(
      caso.ejecutar('11111111-1111-4111-8111-111111111111', {
        metodoPagoId: '99999999-9999-4999-8999-999999999999',
      }),
    ).rejects.toBeInstanceOf(ValidacionError);
  });

  it('propaga ConflictoError cuando la referencia ya existe en la póliza', async () => {
    const repo = crearRepoMock();
    repo.buscarPorId.mockResolvedValue(crearPagoDePrueba('REGISTRADO'));
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('500.00');
    repo.actualizar.mockRejectedValue(
      new ConflictoError('Referencia duplicada', {
        campo: 'referencia',
        motivo: 'REFERENCIA_DUPLICADA',
      }),
    );

    const caso = new ActualizarPagoUseCase(repo, clock);
    await expect(
      caso.ejecutar('11111111-1111-4111-8111-111111111111', { referencia: 'REF-DUP' }),
    ).rejects.toBeInstanceOf(ConflictoError);
  });
});
