export const SERVICIO_TOTP = Symbol('ServicioTotpPort');

/** HU-52: generación y verificación de secretos/códigos TOTP y códigos de recuperación. */
export interface ServicioTotpPort {
  generarSecreto(): string;
  generarUri(email: string, secreto: string): string;
  verificarCodigo(secreto: string, codigo: string): boolean;
  generarCodigosRecuperacion(cantidad?: number): string[];
}
