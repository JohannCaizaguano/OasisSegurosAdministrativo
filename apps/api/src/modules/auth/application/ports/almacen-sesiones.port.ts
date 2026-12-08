export const ALMACEN_SESIONES = Symbol('AlmacenSesionesPort');

export type ResultadoRotacion = 'ROTADA' | 'EXPIRADA' | 'REUTILIZADA';

export interface MetadatosSesionEntrada {
  ipRed?: string | null;
  dispositivo?: string | null;
}

export interface RegistroSesionActiva {
  sid: string;
  ipRed: string | null;
  dispositivo: string | null;
  creadaEn: string;
  ultimaActividadEn: string;
}

/**
 * Sesiones activas por familia de rotación (ADR-016): cada `sid` guarda su `jti` vigente con un TTL
 * de inactividad que se desliza con cada uso.
 */
export interface AlmacenSesionesPort {
  abrir(
    usuarioId: string,
    sid: string,
    jti: string,
    metadatos?: MetadatosSesionEntrada,
  ): Promise<void>;
  /** Cambia el `jti` vigente; un `jti` que no es el vigente revoca la sesión (reutilización). */
  rotar(
    usuarioId: string,
    sid: string,
    jtiPresentado: string,
    jtiNuevo: string,
  ): Promise<ResultadoRotacion>;
  /** Extiende la inactividad; false si la sesión ya no existe. */
  tocar(usuarioId: string, sid: string): Promise<boolean>;
  cerrar(usuarioId: string, sid: string): Promise<void>;
  cerrarDemas(usuarioId: string, sidVigente: string): Promise<void>;
  /** Cierra todas las sesiones del usuario (desactivar, cambiar rol o restablecer contraseña, D8). */
  cerrarTodas(usuarioId: string): Promise<void>;
  listar(usuarioId: string): Promise<RegistroSesionActiva[]>;
  existe(usuarioId: string, sid: string): Promise<boolean>;
}
