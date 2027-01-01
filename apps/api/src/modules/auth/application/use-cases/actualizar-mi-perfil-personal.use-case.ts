import type { ActualizarMiPerfilPersonalInput, SesionActual } from '@oasis/shared';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';

export class ActualizarMiPerfilPersonalUseCase {
  constructor(private readonly usuarios: UsuarioAuthRepositoryPort) {}

  async ejecutar(usuarioId: string, datos: ActualizarMiPerfilPersonalInput): Promise<SesionActual> {
    const existente = await this.usuarios.buscarPorId(usuarioId);
    if (!existente) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }
    const cargo = datos.cargo?.trim() ? datos.cargo.trim() : null;
    const actualizado = await this.usuarios.actualizarPerfil(usuarioId, {
      nombre: datos.nombre.trim(),
      cargo,
    });
    return {
      id: actualizado.id,
      email: actualizado.email,
      rol: actualizado.rol,
      nombre: actualizado.nombre,
      cargo: actualizado.cargo,
      clienteId: actualizado.clienteId,
      totpActivo: actualizado.totpActivo,
      debeCambiarContrasena: actualizado.debeCambiarContrasena,
      politicaPendiente: actualizado.politicaPendiente,
      politicaAceptadaEn: actualizado.politicaAceptadaEn,
    };
  }
}
