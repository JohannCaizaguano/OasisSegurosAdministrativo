import { ReglaNegocioError } from '../../../shared-kernel/domain-error';

/** Una solicitud se resuelve una sola vez (D12). */
export function solicitudYaResuelta(): ReglaNegocioError {
  return new ReglaNegocioError('La solicitud ya fue resuelta', {
    motivo: 'SOLICITUD_YA_RESUELTA',
  });
}

/** D13: solo el acceso entrega el archivo con los datos personales. */
export function solicitudNoEsAcceso(): ReglaNegocioError {
  return new ReglaNegocioError('Solo una solicitud de acceso genera la exportación de datos', {
    motivo: 'SOLICITUD_NO_ES_ACCESO',
  });
}

/** D13: el archivo se entrega después de resolver la solicitud. */
export function solicitudNoResuelta(): ReglaNegocioError {
  return new ReglaNegocioError(
    'La solicitud de acceso debe estar resuelta antes de exportar los datos',
    { motivo: 'SOLICITUD_NO_RESUELTA' },
  );
}
