export const COLA_ANCLAJE = Symbol('ColaAnclajePort');

/**
 * Cola del anclaje (Transactional Outbox) con `jobId = reciboId`. Reencolar un
 * job terminado debe crear uno nuevo: lo necesitan el reintento manual y el
 * barrido.
 */
export interface ColaAnclajePort {
  encolarAnclaje(reciboId: string): Promise<void>;
  /** D18: viaja con el `motivoHash` guardado, el mismo que se registra en el contrato. */
  encolarAnulacion(reciboId: string, motivoHash: string): Promise<void>;
  /**
   * Reencola la anulación solo si su job se perdió o falló; uno en curso o terminado se respeta,
   * así el barrido no repite lo que la cadena ya confirmó.
   */
  reencolarAnulacionPerdida(reciboId: string, motivoHash: string): Promise<void>;
  /** Elimina el job del recibo, esté en espera, activo o ya finalizado. */
  desencolarAnclaje(reciboId: string): Promise<void>;
}
