import type { SesionActual } from '@oasis/shared';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';

export class ObtenerSesionUseCase {
  constructor(private readonly usuarios: UsuarioAuthRepositoryPort) {}

  /** D2 y D4: la SPA decide con estos avisos si manda a cambiar la contraseña o a la política. */
  async ejecutar(usuarioId: string): Promise<SesionActual> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }
    return {
      id: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
      nombre: usuario.nombre,
      cargo: usuario.cargo,
      clienteId: usuario.clienteId,
      totpActivo: usuario.totpActivo,
      debeCambiarContrasena: usuario.debeCambiarContrasena,
      politicaPendiente: usuario.politicaPendiente,
      politicaAceptadaEn: usuario.politicaAceptadaEn,
    };
  }
}
