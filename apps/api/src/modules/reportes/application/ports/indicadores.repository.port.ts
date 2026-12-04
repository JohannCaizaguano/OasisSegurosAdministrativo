import type { IndicadoresCliente, IndicadoresPersonal } from '@oasis/shared';

export const INDICADORES_REPOSITORY_PORT = Symbol('IndicadoresRepositoryPort');

export type DatosIndicadoresPersonal = Omit<IndicadoresPersonal, 'generadoEn'>;

export interface IndicadoresRepositoryPort {
  /** `hoy` es la fecha `aaaa-mm-dd` de Guayaquil. */
  indicadoresPersonal(hoy: string): Promise<DatosIndicadoresPersonal>;
  indicadoresCliente(clienteId: string, hoy: string): Promise<IndicadoresCliente>;
}
