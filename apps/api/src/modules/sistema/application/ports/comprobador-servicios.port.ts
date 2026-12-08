import type { EstadoServicio } from '@oasis/shared';

export const COMPROBADOR_SERVICIOS = Symbol('ComprobadorServiciosPort');

/** HU-56: comprueba API, base de datos, Redis, worker y red con su latencia. */
export interface ComprobadorServiciosPort {
  comprobar(): Promise<EstadoServicio[]>;
}
