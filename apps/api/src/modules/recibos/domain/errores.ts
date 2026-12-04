import { ReglaNegocioError } from '../../../shared-kernel/domain-error';

/** HU-27 (D17): solo un recibo anclado se anula en el contrato. */
export function reciboNoAnclado(): ReglaNegocioError {
  return new ReglaNegocioError('Solo se puede anular un recibo anclado', {
    motivo: 'RECIBO_NO_ANCLADO',
  });
}

export function reciboYaAnulado(): ReglaNegocioError {
  return new ReglaNegocioError('El recibo ya está anulado', { motivo: 'RECIBO_YA_ANULADO' });
}

/** D18: el worker necesita el hash del motivo guardado para llamar a `anular()` en el contrato. */
export function motivoHashAusente(): ReglaNegocioError {
  return new ReglaNegocioError('El recibo anulado no tiene el hash de su motivo', {
    motivo: 'MOTIVO_HASH_AUSENTE',
  });
}
