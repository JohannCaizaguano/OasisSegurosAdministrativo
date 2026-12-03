export const ACEPTACION_POLITICA_REPOSITORY = Symbol('AceptacionPoliticaRepositoryPort');

export interface RegistroAceptacionPolitica {
  usuarioId: string;
  version: string;
  aceptadaEn: Date;
  ip: string | null;
}

/**
 * Historial de aceptaciones de la política (HU-33, D4). La fila del historial y la versión vigente
 * del usuario se escriben en una sola transacción: o queda constancia de las dos o de ninguna.
 */
export interface AceptacionPoliticaRepositoryPort {
  registrar(registro: RegistroAceptacionPolitica): Promise<void>;
}
