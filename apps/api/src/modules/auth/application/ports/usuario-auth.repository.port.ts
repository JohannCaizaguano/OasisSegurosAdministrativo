import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';

export const USUARIO_AUTH_REPOSITORY = Symbol('UsuarioAuthRepositoryPort');

export interface DatosPerfilPersonal {
  nombre: string;
  cargo: string | null;
}

export interface UsuarioAuthRepositoryPort {
  buscarPorEmail(email: string): Promise<UsuarioCredenciales | null>;
  buscarPorId(id: string): Promise<UsuarioCredenciales | null>;
  /** `debeCambiarContrasena` se escribe junto con el hash: son el mismo hecho (D2). */
  actualizarPasswordHash(
    id: string,
    passwordHash: string,
    debeCambiarContrasena?: boolean,
  ): Promise<void>;
  actualizarPerfil(id: string, datos: DatosPerfilPersonal): Promise<UsuarioCredenciales>;
  registrarUltimoIngreso(id: string, fecha: Date): Promise<void>;
  guardarSecretoTotpPendiente?(id: string, secreto: string): Promise<void>;
  activarTotp?(id: string, codigosRecuperacionHashes: string[]): Promise<void>;
  desactivarTotp?(id: string): Promise<void>;
  actualizarCodigosRecuperacionTotp?(
    id: string,
    codigosRecuperacionHashes: string[],
  ): Promise<void>;
}
