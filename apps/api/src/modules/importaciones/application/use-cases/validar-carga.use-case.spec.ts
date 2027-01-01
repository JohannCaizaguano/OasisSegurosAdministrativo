import { ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import type { ValidarPagoUseCase } from '../../../pagos/application/use-cases/validar-pago.use-case';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';
import { ValidarCargaUseCase } from './validar-carga.use-case';

const IMPORTACION_ID = '11111111-1111-4111-8111-111111111111';
const USUARIO_ID = '22222222-2222-4222-8222-222222222222';

function crearDobles(
  carga: {
    id: string;
    tipo: 'CLIENTES' | 'POLIZAS' | 'PAGOS_ASEGURADORA';
    pagoIdsRegistrados: string[];
  } | null,
) {
  const importaciones = {
    buscarParaValidacion: jest.fn().mockResolvedValue(carga),
  } as unknown as ImportacionesRepositoryPort;
  const validarPago = {
    ejecutar: jest.fn(),
  } as unknown as ValidarPagoUseCase;
  const registrarAccion = {
    ejecutar: jest.fn().mockResolvedValue(undefined),
  } as unknown as RegistrarAccionUseCase;
  return {
    importaciones,
    validarPago,
    registrarAccion,
    caso: new ValidarCargaUseCase(importaciones, validarPago, registrarAccion),
  };
}

describe('ValidarCargaUseCase (HU-50, D3)', () => {
  it('responde 404 si la importación no existe', async () => {
    const deps = crearDobles(null);

    await expect(
      deps.caso.ejecutar({ importacionId: IMPORTACION_ID, usuarioId: USUARIO_ID }),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('responde 422 si la importación no es de tipo PAGOS_ASEGURADORA', async () => {
    const deps = crearDobles({
      id: IMPORTACION_ID,
      tipo: 'CLIENTES',
      pagoIdsRegistrados: [],
    });

    await expect(
      deps.caso.ejecutar({ importacionId: IMPORTACION_ID, usuarioId: USUARIO_ID }),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'TIPO_IMPORTACION_INVALIDO' },
    });
  });

  it('valida los pagos REGISTRADO en orden; si uno falla por regla de negocio pasa a fallidos y los demás se validan', async () => {
    const P1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const P2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const P3 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const deps = crearDobles({
      id: IMPORTACION_ID,
      tipo: 'PAGOS_ASEGURADORA',
      pagoIdsRegistrados: [P1, P2, P3],
    });
    jest
      .mocked(deps.validarPago.ejecutar)
      .mockResolvedValueOnce({
        pago: {} as never,
        recibo: { id: 'r-1', codigo: 'REC-2026-00001' } as never,
      })
      .mockRejectedValueOnce(
        new ReglaNegocioError('El monto supera el saldo pendiente de la póliza', {
          motivo: 'SALDO_EXCEDIDO',
        }),
      )
      .mockResolvedValueOnce({
        pago: {} as never,
        recibo: { id: 'r-3', codigo: 'REC-2026-00002' } as never,
      });

    const resultado = await deps.caso.ejecutar({
      importacionId: IMPORTACION_ID,
      usuarioId: USUARIO_ID,
      ip: '127.0.0.1',
      requestId: 'req-1',
    });

    expect(resultado).toEqual({
      validados: [
        { pagoId: P1, reciboId: 'r-1', codigo: 'REC-2026-00001' },
        { pagoId: P3, reciboId: 'r-3', codigo: 'REC-2026-00002' },
      ],
      fallidos: [
        {
          pagoId: P2,
          motivo: 'SALDO_EXCEDIDO',
          mensaje: 'El monto supera el saldo pendiente de la póliza',
        },
      ],
    });
    expect(deps.validarPago.ejecutar).toHaveBeenNthCalledWith(1, P1, USUARIO_ID);
    expect(deps.validarPago.ejecutar).toHaveBeenNthCalledWith(2, P2, USUARIO_ID);
    expect(deps.validarPago.ejecutar).toHaveBeenNthCalledWith(3, P3, USUARIO_ID);
    expect(deps.registrarAccion.ejecutar).toHaveBeenCalledTimes(2);
    expect(deps.registrarAccion.ejecutar).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        usuarioId: USUARIO_ID,
        accion: 'VALIDAR',
        entidad: 'Pago',
        entidadId: P1,
      }),
    );
  });
});
