import { aCentavos, aMonto } from '@oasis/shared';

import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { CorreoAEnviar } from '../../../notificaciones/domain/correo';
import { enmascararDestinatario, fechaParaCorreo } from '../../../notificaciones/domain/correo';
import type { Pago } from '../../domain/pago';

export type EventoPago =
  | { plantilla: 'pago-validado'; codigoRecibo: string }
  | { plantilla: 'pago-rechazado'; motivo: string };

/**
 * HU-39 (D16): encola el aviso del pago **después** del commit. Si el cliente no tiene correo no se
 * encola y se registra `info`; si la cola falla, se registra `error` y la operación sigue igual.
 */
export async function notificarPago(
  cola: ColaNotificacionesPort,
  registro: RegistroAplicacion,
  pago: Pago,
  evento: EventoPago,
): Promise<void> {
  const para = pago.clienteEmail?.trim() ?? '';
  if (para.length === 0) {
    registro.info(
      { pagoId: pago.id, plantilla: evento.plantilla, motivo: 'SIN_CORREO' },
      'El cliente no tiene correo: no se envía el aviso del pago',
    );
    return;
  }

  try {
    await cola.encolar(correoDelPago(pago, para, evento));
  } catch (error: unknown) {
    registro.error(
      {
        err: error,
        pagoId: pago.id,
        plantilla: evento.plantilla,
        para: enmascararDestinatario(para),
      },
      'No se pudo encolar el aviso del pago',
    );
  }
}

function correoDelPago(pago: Pago, para: string, evento: EventoPago): CorreoAEnviar {
  const datos = {
    nombre: pago.clienteNombre ?? '',
    numeroPoliza: pago.numeroPoliza ?? '',
    // D15: el monto y la fecha viajan ya formateados para el correo.
    monto: aMonto(aCentavos(pago.monto)),
    fechaPago: fechaParaCorreo(pago.fechaPago),
  };
  return evento.plantilla === 'pago-validado'
    ? {
        plantilla: 'pago-validado',
        para,
        datos: { ...datos, codigoRecibo: evento.codigoRecibo },
      }
    : { plantilla: 'pago-rechazado', para, datos: { ...datos, motivo: evento.motivo } };
}
