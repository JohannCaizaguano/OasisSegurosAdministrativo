export const TOKENS_RECUPERACION = Symbol('TokensRecuperacionPort');

export interface RegistroTokenRecuperacion {
  id: string;
  usuarioId: string;
  expiraEn: Date;
  usadoEn: Date | null;
}

/**
 * HU-31 (D4): persistencia de tokens de recuperación de contraseña (solo SHA-256 en BD).
 * Crear un token nuevo invalida los previos sin usar del mismo usuario.
 */
export interface TokensRecuperacionPort {
  crear(usuarioId: string, tokenHash: string, expiraEn: Date, ahora?: Date): Promise<void>;
  buscarPorHash(tokenHash: string): Promise<RegistroTokenRecuperacion | null>;
  /** Marca `usadoEn` atómicamente solo si aún es `null`; devuelve `true` si lo marcó. */
  marcarUsado(id: string, usadoEn: Date): Promise<boolean>;
}
