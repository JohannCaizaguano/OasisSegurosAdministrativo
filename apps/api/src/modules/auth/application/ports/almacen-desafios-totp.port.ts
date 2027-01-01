export const ALMACEN_DESAFIOS_TOTP = Symbol('AlmacenDesafiosTotpPort');

/** HU-52: almacén efímero en Redis (`totp:desafio:<hash>`) para desafíos TOTP de inicio de sesión. */
export interface AlmacenDesafiosTotpPort {
  guardar(desafioHash: string, usuarioId: string, ttlSegundos: number): Promise<void>;
  obtenerUsuarioId(desafioHash: string): Promise<string | null>;
  eliminar(desafioHash: string): Promise<void>;
}
