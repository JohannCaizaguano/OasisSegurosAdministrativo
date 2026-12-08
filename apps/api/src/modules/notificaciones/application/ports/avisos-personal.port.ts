export const AVISOS_PERSONAL = Symbol('AvisosPersonalPort');

/** Avisos que el código emite hoy; el tipo es también la clave del cooldown en Redis. */
export type TipoAvisoPersonal = 'cuotas-por-vencer' | 'saldo-bajo' | 'recibo-fallido';

export interface DatosAvisoPersonal {
  tipo: TipoAvisoPersonal;
  clave: string;
  asunto: string;
  titulo: string;
  mensaje: string;
  enlace?: string;
}

/** HU-79: emite avisos internos a los ADMIN activos con cooldown en Redis. */
export interface AvisosPersonalPort {
  notificar(datos: DatosAvisoPersonal): Promise<number>;
}
