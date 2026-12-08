import type { IndicadoresCliente, IndicadoresPersonal } from '@oasis/shared';

export const INDICADORES_REPOSITORY_PORT = Symbol('IndicadoresRepositoryPort');

export type DatosIndicadoresPersonal = Omit<IndicadoresPersonal, 'generadoEn'>;

/** HU-30: rango opcional del panel; sin él se mantiene el comportamiento del mes en curso. */
export interface RangoIndicadores {
  desde?: string;
  hasta?: string;
}

export interface IndicadoresRepositoryPort {
  /** `hoy` es la fecha `aaaa-mm-dd` de Guayaquil. */
  indicadoresPersonal(hoy: string, rango?: RangoIndicadores): Promise<DatosIndicadoresPersonal>;
  indicadoresCliente(clienteId: string, hoy: string): Promise<IndicadoresCliente>;
}
