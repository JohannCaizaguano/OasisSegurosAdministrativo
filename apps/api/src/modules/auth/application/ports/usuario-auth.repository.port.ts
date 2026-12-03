import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';

export const USUARIO_AUTH_REPOSITORY = Symbol('UsuarioAuthRepositoryPort');

export interface UsuarioAuthRepositoryPort {
  buscarPorEmail(email: string): Promise<UsuarioCredenciales | null>;
  buscarPorId(id: string): Promise<UsuarioCredenciales | null>;
  /** `debeCambiarContrasena` se escribe junto con el hash: son el mismo hecho (D2). */
  actualizarPasswordHash(
    id: string,
    passwordHash: string,
    debeCambiarContrasena?: boolean,
  ): Promise<void>;
}
