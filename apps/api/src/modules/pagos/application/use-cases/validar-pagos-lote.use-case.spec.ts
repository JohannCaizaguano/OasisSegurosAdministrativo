import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import { Recibo } from '../../../recibos/domain/recibo';
import { Pago } from '../../domain/pago';
import type { ResultadoValidacion, ValidarPagoUseCase } from './validar-pago.use-case';
import { ValidarPagosLoteUseCase } from './validar-pagos-lote.use-case';

function resultadoValidacion(
  pagoId: string,
  reciboId: string,
  codigo: string,
): ResultadoValidacion {
  return {
    pago: Pago.reconstituir({
      id: pagoId,
      polizaId: 'pol-1',
      metodoPagoId: 'mp-1',
      monto: '100.00',
      fechaPago: '2026-10-15',
      metodo: 'TRANSFERENCIA',
      referencia: `REF-${pagoId}`,
      estado: 'VALIDADO',
      registradoPorId: 'u-1',
      validadoPorId: 'u-admin',
      validadoEn: '2026-10-15T12:00:00.000Z',
      rechazadoPorId: null,
      rechazadoEn: null,
      nota: null,
      motivoRechazo: null,
      createdAt: '2026-10-15T10:00:00.000Z',
      updatedAt: '2026-10-15T12:00:00.000Z',
    }),
    recibo: Recibo.reconstituir({
      id: reciboId,
      pagoId,
      codigo,
      idOnchain: `0x${'1'.repeat(64)}`,
      hashRecibo: `0x${'2'.repeat(64)}`,
      sal: '0x' + '3'.repeat(64),
      payloadCanonico: '{}',
      chainId: 31337,
      contractAddress: '0x' + '4'.repeat(40),
      estado: 'PENDIENTE_ANCLAJE',
      txHash: null,
      blockNumber: null,
      gasUsed: null,
      effectiveGasPrice: null,
      intentos: 0,
      ultimoError: null,
      creadoEn: '2026-10-15T12:00:00.000Z',
      enviadoEn: null,
      ancladoEn: null,
    }),
  };
}

describe('ValidarPagosLoteUseCase', () => {
  it('valida todos los pagos del lote y registra una fila de auditoría por pago validado', async () => {
    const validarPago = {
      ejecutar: jest
        .fn()
        .mockResolvedValueOnce(resultadoValidacion('p-1', 'r-1', 'OAS-0001'))
        .mockResolvedValueOnce(resultadoValidacion('p-2', 'r-2', 'OAS-0002')),
    } as unknown as jest.Mocked<ValidarPagoUseCase>;
    const registrarAccion = {
      ejecutar: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<RegistrarAccionUseCase>;

    const useCase = new ValidarPagosLoteUseCase(validarPago, registrarAccion);
    const respuesta = await useCase.ejecutar({
      pagoIds: ['p-1', 'p-2'],
      usuarioId: 'u-admin',
      ip: '190.152.10.1',
    });

    expect(respuesta).toEqual({
      validados: [
        { pagoId: 'p-1', reciboId: 'r-1', codigo: 'OAS-0001' },
        { pagoId: 'p-2', reciboId: 'r-2', codigo: 'OAS-0002' },
      ],
      fallidos: [],
    });
    expect(validarPago.ejecutar).toHaveBeenNthCalledWith(1, 'p-1', 'u-admin');
    expect(validarPago.ejecutar).toHaveBeenNthCalledWith(2, 'p-2', 'u-admin');
    expect(registrarAccion.ejecutar).toHaveBeenCalledTimes(2);
    expect(registrarAccion.ejecutar).toHaveBeenNthCalledWith(1, {
      usuarioId: 'u-admin',
      accion: 'VALIDAR',
      entidad: 'Pago',
      entidadId: 'p-1',
      ip: '190.152.10.1',
      detalle: expect.objectContaining({
        lote: true,
        reciboCodigo: 'OAS-0001',
      }),
    });
  });

  it('continúa el lote si el segundo pago falla con MONTO_SUPERA_SALDO o POLIZA_NO_VIGENTE', async () => {
    const validarPago = {
      ejecutar: jest
        .fn()
        .mockResolvedValueOnce(resultadoValidacion('p-1', 'r-1', 'OAS-0001'))
        .mockRejectedValueOnce(
          new ReglaNegocioError('El monto supera el saldo pendiente', {
            campo: 'monto',
            motivo: 'MONTO_SUPERA_SALDO',
            saldo: '50.00',
          }),
        )
        .mockRejectedValueOnce(
          new ReglaNegocioError('La póliza no está vigente', {
            campo: 'polizaId',
            motivo: 'POLIZA_NO_VIGENTE',
          }),
        )
        .mockResolvedValueOnce(resultadoValidacion('p-4', 'r-4', 'OAS-0004')),
    } as unknown as jest.Mocked<ValidarPagoUseCase>;
    const registrarAccion = {
      ejecutar: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<RegistrarAccionUseCase>;

    const useCase = new ValidarPagosLoteUseCase(validarPago, registrarAccion);
    const respuesta = await useCase.ejecutar({
      pagoIds: ['p-1', 'p-2', 'p-3', 'p-4'],
      usuarioId: 'u-op',
    });

    expect(respuesta.validados).toEqual([
      { pagoId: 'p-1', reciboId: 'r-1', codigo: 'OAS-0001' },
      { pagoId: 'p-4', reciboId: 'r-4', codigo: 'OAS-0004' },
    ]);
    expect(respuesta.fallidos).toEqual([
      {
        pagoId: 'p-2',
        motivo: 'MONTO_SUPERA_SALDO',
        mensaje: 'El monto supera el saldo pendiente',
      },
      {
        pagoId: 'p-3',
        motivo: 'POLIZA_NO_VIGENTE',
        mensaje: 'La póliza no está vigente',
      },
    ]);
    expect(registrarAccion.ejecutar).toHaveBeenCalledTimes(2);
  });

  it('deduplica pagoIds conservando el orden recibido', async () => {
    const validarPago = {
      ejecutar: jest
        .fn()
        .mockResolvedValueOnce(resultadoValidacion('p-2', 'r-2', 'OAS-0002'))
        .mockResolvedValueOnce(resultadoValidacion('p-1', 'r-1', 'OAS-0001')),
    } as unknown as jest.Mocked<ValidarPagoUseCase>;
    const registrarAccion = {
      ejecutar: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<RegistrarAccionUseCase>;

    const useCase = new ValidarPagosLoteUseCase(validarPago, registrarAccion);
    const respuesta = await useCase.ejecutar({
      pagoIds: ['p-2', 'p-1', 'p-2', 'p-1'],
      usuarioId: 'u-admin',
    });

    expect(validarPago.ejecutar).toHaveBeenCalledTimes(2);
    expect(validarPago.ejecutar).toHaveBeenNthCalledWith(1, 'p-2', 'u-admin');
    expect(validarPago.ejecutar).toHaveBeenNthCalledWith(2, 'p-1', 'u-admin');
    expect(respuesta.validados.map((v) => v.pagoId)).toEqual(['p-2', 'p-1']);
  });

  it('usa error.codigo como motivo cuando el DomainError no trae detalles.motivo', async () => {
    const validarPago = {
      ejecutar: jest.fn().mockRejectedValueOnce(new NoEncontradoError('Pago', 'p-404')),
    } as unknown as jest.Mocked<ValidarPagoUseCase>;
    const registrarAccion = {
      ejecutar: jest.fn(),
    } as unknown as jest.Mocked<RegistrarAccionUseCase>;

    const useCase = new ValidarPagosLoteUseCase(validarPago, registrarAccion);
    const respuesta = await useCase.ejecutar({
      pagoIds: ['p-404'],
      usuarioId: 'u-admin',
    });

    expect(respuesta.validados).toEqual([]);
    expect(respuesta.fallidos).toEqual([
      {
        pagoId: 'p-404',
        motivo: 'NO_ENCONTRADO',
        mensaje: 'Pago no encontrado: p-404',
      },
    ]);
    expect(registrarAccion.ejecutar).not.toHaveBeenCalled();
  });
});
