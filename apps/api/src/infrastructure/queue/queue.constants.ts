/** Nombre de la cola de anclaje (Transactional Outbox). */
export const COLA_ANCLAJE_RECIBOS = 'anclaje-recibos';

/** Nombres de job dentro de la cola. */
export const JOB_ANCLAR_RECIBO = 'anclar-recibo';
export const JOB_ANULAR_RECIBO = 'anular-recibo';

/** Cola de notificaciones por correo (HT-12, ADR-023). */
export const COLA_NOTIFICACIONES = 'notificaciones';
export const JOB_ENVIAR_CORREO = 'enviar-correo';

/**
 * D14: 5 intentos con espera exponencial desde 30 s. El job lleva la contraseña temporal de HU-05
 * en claro, así que se elimina completado o fallido; el diagnóstico queda en el log del procesador.
 */
export const OPCIONES_JOBS_NOTIFICACION = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: true,
};
