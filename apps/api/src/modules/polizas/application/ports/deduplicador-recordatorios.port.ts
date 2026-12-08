export const DEDUPLICADOR_RECORDATORIOS = Symbol('DeduplicadorRecordatoriosPort');

/** Reserva una clave con TTL de forma atómica; devuelve `false` si ya fue reservada. */
export interface DeduplicadorRecordatoriosPort {
  reservar(clave: string, ttlSegundos: number): Promise<boolean>;
}
