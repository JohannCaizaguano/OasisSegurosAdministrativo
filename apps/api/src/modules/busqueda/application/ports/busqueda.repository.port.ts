import type { BusquedaGlobalRespuesta } from '@oasis/shared';

export const BUSQUEDA_REPOSITORY = Symbol('BusquedaRepositoryPort');

export interface OpcionesBusqueda {
  /** RN-07: cuando el que consulta es CLIENTE, limita los tres grupos a su cliente. */
  clienteId?: string;
}

export interface BusquedaRepositoryPort {
  /** `termino` ya viene normalizado (minúsculas y sin diacríticos). */
  buscar(termino: string, opciones: OpcionesBusqueda): Promise<BusquedaGlobalRespuesta>;
}
