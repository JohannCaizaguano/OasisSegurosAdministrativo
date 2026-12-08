import type { SolicitudTitular as SolicitudTitularRespuesta } from '@oasis/shared';

import type { SolicitudTitular } from '../../domain/solicitud-titular';

/** Proyección común del personal y del portal para una solicitud (D12). */
export function aRespuestaSolicitud(
  solicitud: SolicitudTitular,
  ahora: Date,
): SolicitudTitularRespuesta {
  return {
    id: solicitud.id,
    clienteId: solicitud.clienteId,
    clienteNombre: solicitud.clienteNombre,
    tipo: solicitud.tipo,
    recibidaEn: solicitud.recibidaEn,
    venceEn: solicitud.venceEn,
    estado: solicitud.estado,
    resueltaEn: solicitud.resueltaEn,
    resueltaPorId: solicitud.resueltaPorId,
    detalleCliente: solicitud.detalleCliente,
    nota: solicitud.nota,
    porVencer: solicitud.porVencer(ahora),
  };
}
