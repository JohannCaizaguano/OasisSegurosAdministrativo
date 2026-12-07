import type { PagoLoteFallido, PagoLoteValidado, ValidarPagosLoteRespuesta } from '@oasis/shared';

import { DomainError } from '../../../../shared-kernel/domain-error';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import type { ValidarPagoUseCase } from './validar-pago.use-case';

export interface EntradaValidarPagosLote {
  pagoIds: string[];
  usuarioId: string;
  ip?: string | null;
  requestId?: string | null;
}

function extraerMotivo(error: DomainError): string {
  if (
    typeof error.detalles === 'object' &&
    error.detalles !== null &&
    'motivo' in error.detalles &&
    typeof (error.detalles as { motivo?: unknown }).motivo === 'string'
  ) {
    return (error.detalles as { motivo: string }).motivo;
  }
  return error.codigo;
}

/**
 * HU-71: valida un lote de pagos de forma secuencial e independiente. Cada pago corre en su propia
 * transacción dentro de `ValidarPagoUseCase` para respetar RN-01, RN-02 y RN-03 sin abortar el
 * resto del lote cuando uno falla por regla de negocio.
 */
export class ValidarPagosLoteUseCase {
  constructor(
    private readonly validarPago: ValidarPagoUseCase,
    private readonly registrarAccion: RegistrarAccionUseCase,
  ) {}

  async ejecutar(entrada: EntradaValidarPagosLote): Promise<ValidarPagosLoteRespuesta> {
    const idsUnicos = [...new Set(entrada.pagoIds)];
    const validados: PagoLoteValidado[] = [];
    const fallidos: PagoLoteFallido[] = [];

    for (const pagoId of idsUnicos) {
      try {
        const resultado = await this.validarPago.ejecutar(pagoId, entrada.usuarioId);
        validados.push({
          pagoId,
          reciboId: resultado.recibo.id,
          codigo: resultado.recibo.codigo,
        });
        await this.registrarAccion.ejecutar({
          usuarioId: entrada.usuarioId,
          accion: 'VALIDAR',
          entidad: 'Pago',
          entidadId: pagoId,
          ip: entrada.ip ?? null,
          detalle: {
            metodo: 'POST',
            ruta: '/pagos/validar-lote',
            requestId: entrada.requestId ?? null,
            lote: true,
            reciboCodigo: resultado.recibo.codigo,
          },
        });
      } catch (error: unknown) {
        if (error instanceof DomainError) {
          fallidos.push({
            pagoId,
            motivo: extraerMotivo(error),
            mensaje: error.message,
          });
          continue;
        }
        throw error;
      }
    }

    return { validados, fallidos };
  }
}
