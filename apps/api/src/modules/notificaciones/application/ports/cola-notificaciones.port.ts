import type { CorreoAEnviar } from '../../domain/correo';

export const COLA_NOTIFICACIONES_PORT = Symbol('ColaNotificacionesPort');

/**
 * Cola `notificaciones` (ADR-023): el API encola `{ plantilla, para, datos }` después del commit y
 * no espera al SMTP. El worker renderiza y envía.
 */
export interface ColaNotificacionesPort {
  encolar(correo: CorreoAEnviar): Promise<void>;
}
