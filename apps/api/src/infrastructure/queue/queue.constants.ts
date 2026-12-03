/** Nombre de la cola de anclaje (Transactional Outbox). */
export const COLA_ANCLAJE_RECIBOS = 'anclaje-recibos';

/** Nombres de job dentro de la cola. */
export const JOB_ANCLAR_RECIBO = 'anclar-recibo';
export const JOB_ANULAR_RECIBO = 'anular-recibo';

/** Cola de notificaciones por correo (HT-12, ADR-023). */
export const COLA_NOTIFICACIONES = 'notificaciones';
export const JOB_ENVIAR_CORREO = 'enviar-correo';

/**
 * D14: 5 intentos con espera exponencial desde 30 s; el job completado se elimina (lleva la
 * contraseña temporal de HU-05) y el fallido se conserva 7 días para diagnóstico.
 */
export const OPCIONES_JOBS_NOTIFICACION = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 30_000 },
  removeOnComplete: true,
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};
