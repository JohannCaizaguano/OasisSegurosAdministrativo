import type { PagoLoteFallido, PagoLoteValidado, ResultadoValidacionCarga } from '@oasis/shared';

import {
  DomainError,
  NoEncontradoError,
  ReglaNegocioError,
} from '../../../../shared-kernel/domain-error';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import type { ValidarPagoUseCase } from '../../../pagos/application/use-cases/validar-pago.use-case';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';

export interface EntradaValidarCarga {
  importacionId: string;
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
 * HU-50 (D3): valida en orden cronológico todos los pagos REGISTRADO de una carga de
 * `PAGOS_ASEGURADORA`. Cada pago corre en su propia transacción dentro de `ValidarPagoUseCase`
 * para revalidar RN-01, RN-02 y RN-03, encolar anclaje y correo HU-39 y dejar su entrada `VALIDAR`
 * sobre `Pago`, sin detener el resto cuando uno falla por regla de negocio.
 */
export class ValidarCargaUseCase {
  constructor(
    private readonly importaciones: ImportacionesRepositoryPort,
    private readonly validarPago: ValidarPagoUseCase,
    private readonly registrarAccion: RegistrarAccionUseCase,
  ) {}

  async ejecutar(entrada: EntradaValidarCarga): Promise<ResultadoValidacionCarga> {
    const carga = await this.importaciones.buscarParaValidacion(entrada.importacionId);
    if (!carga) {
      throw new NoEncontradoError('Importación', entrada.importacionId);
    }
    if (carga.tipo !== 'PAGOS_ASEGURADORA') {
      throw new ReglaNegocioError(
        'Solo se pueden validar pagos de una carga de pagos de aseguradora',
        { motivo: 'TIPO_IMPORTACION_INVALIDO' },
      );
    }

    const validados: PagoLoteValidado[] = [];
    const fallidos: PagoLoteFallido[] = [];

    for (const pagoId of carga.pagoIdsRegistrados) {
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
            ruta: `/importaciones/${entrada.importacionId}/validar-pagos`,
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
