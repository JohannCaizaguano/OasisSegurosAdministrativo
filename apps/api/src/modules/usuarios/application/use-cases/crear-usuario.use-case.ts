import type { CrearUsuarioInput } from '@oasis/shared';

import { ConflictoError } from '../../../../shared-kernel/domain-error';
import type { HasherPort } from '../../../auth/application/ports/hasher.port';
import {
  ValidadorContrasenaFuerte,
  esRolPersonal,
} from '../../../auth/domain/validador-contrasena-fuerte';
import type { Usuario } from '../../domain/usuario';
import type { GeneradorContrasenaPort } from '../ports/generador-contrasena.port';
import type { UsuariosRepositoryPort } from '../ports/usuarios.repository.port';

export interface UsuarioCreado {
  usuario: Usuario;
  contrasenaTemporal: string;
}

export class CrearUsuarioUseCase {
  constructor(
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly generador: GeneradorContrasenaPort,
    private readonly hasher: HasherPort,
    private readonly validadorContrasena: ValidadorContrasenaFuerte = new ValidadorContrasenaFuerte(),
  ) {}

  async ejecutar(datos: CrearUsuarioInput): Promise<UsuarioCreado> {
    const email = datos.email.trim().toLowerCase();
    if (await this.usuarios.existeCorreo(email)) {
      throw new ConflictoError('Ya existe un usuario con ese correo', {
        campo: 'email',
        motivo: 'CORREO_DUPLICADO',
      });
    }
    const contrasenaTemporal = this.generador.generar();
    if (esRolPersonal(datos.rol)) {
      this.validadorContrasena.validar(contrasenaTemporal, [email, datos.nombre], 'contrasena');
    }
    const passwordHash = await this.hasher.hashear(contrasenaTemporal);
    const cargo = datos.cargo?.trim() ? datos.cargo.trim() : null;
    const usuario = await this.usuarios.crear({
      email,
      nombre: datos.nombre,
      cargo,
      rol: datos.rol,
      passwordHash,
      // D2: la contraseña es temporal, así que el primer ingreso obliga a cambiarla.
      debeCambiarContrasena: true,
    });
    return { usuario, contrasenaTemporal };
  }
}
