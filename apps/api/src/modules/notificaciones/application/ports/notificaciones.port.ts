import type { Correo } from '../../domain/correo';

export const NOTIFICACIONES = Symbol('NotificacionesPort');

/** Envío de un correo ya renderizado (HT-12). Implementado por el adaptador SMTP del worker. */
export interface NotificacionesPort {
  /** Lanza si el SMTP falla: el procesador de la cola decide el reintento. */
  enviar(para: string, correo: Correo): Promise<void>;
}
