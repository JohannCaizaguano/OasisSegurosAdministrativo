import type { RestablecerContrasenaClienteRespuesta } from '@oasis/shared';

import {
  ConflictoError,
  NoEncontradoError,
  ReglaNegocioError,
} from '../../../../shared-kernel/domain-error';
import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import type { HasherPort } from '../../../auth/application/ports/hasher.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { enmascararDestinatario } from '../../../notificaciones/domain/correo';
import type { Usuario } from '../../domain/usuario';
import type { GeneradorContrasenaPort } from '../ports/generador-contrasena.port';
import type {
  FiltrosCuentasCliente,
  PaginaCuentasCliente,
  UsuariosRepositoryPort,
} from '../ports/usuarios.repository.port';

export class ListarCuentasClienteUseCase {
  constructor(private readonly usuarios: UsuariosRepositoryPort) {}

  ejecutar(filtros: FiltrosCuentasCliente): Promise<PaginaCuentasCliente> {
    return this.usuarios.listarCuentasCliente(filtros);
  }
}

export class RestablecerContrasenaClienteUseCase {
  constructor(
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly generador: GeneradorContrasenaPort,
    private readonly hasher: HasherPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly cola: ColaNotificacionesPort,
    private readonly registro: RegistroAplicacion,
  ) {}

  async ejecutar(id: string): Promise<RestablecerContrasenaClienteRespuesta> {
    const cuenta = await this.usuarios.buscarCuentaClientePorId(id);
    if (!cuenta) {
      throw new NoEncontradoError('Usuario', id);
    }

    const contrasenaTemporal = this.generador.generar();
    const passwordHash = await this.hasher.hashear(contrasenaTemporal);
    await this.usuarios.cambiarHash(id, passwordHash, true);
    await this.sesiones.cerrarTodas(id);

    const correoEnviado = await this.encolarContrasenaRestablecida(
      cuenta.email,
      cuenta.clienteNombre,
      contrasenaTemporal,
    );

    return { contrasenaTemporal, correoEnviado };
  }

  private async encolarContrasenaRestablecida(
    email: string,
    nombre: string,
    contrasenaTemporal: string,
  ): Promise<boolean> {
    const destinatario = email.trim();
    if (destinatario.length === 0) {
      return false;
    }
    try {
      await this.cola.encolar({
        plantilla: 'contrasena-restablecida',
        para: destinatario,
        datos: { nombre, email: destinatario, contrasenaTemporal },
      });
      return true;
    } catch (error: unknown) {
      this.registro.error(
        { err: error, para: enmascararDestinatario(destinatario) },
        'No se pudo encolar el correo de contraseña restablecida',
      );
      return false;
    }
  }
}

export class DesactivarCuentaClienteUseCase {
  constructor(
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly sesiones: AlmacenSesionesPort,
  ) {}

  async ejecutar(id: string): Promise<Usuario> {
    const cuenta = await this.usuarios.buscarCuentaClientePorId(id);
    if (!cuenta) {
      throw new NoEncontradoError('Usuario', id);
    }
    // HU-60: desactivar la cuenta de acceso no desactiva la ficha del cliente.
    const usuario = await this.usuarios.cambiarActivo(id, false);
    await this.sesiones.cerrarTodas(id);
    return usuario;
  }
}

export class ReactivarCuentaClienteUseCase {
  constructor(private readonly usuarios: UsuariosRepositoryPort) {}

  async ejecutar(id: string): Promise<Usuario> {
    const cuenta = await this.usuarios.buscarCuentaClientePorId(id);
    if (!cuenta) {
      throw new NoEncontradoError('Usuario', id);
    }
    if (!cuenta.clienteActivo) {
      throw new ReglaNegocioError('Reactive la ficha del cliente antes de reactivar su cuenta', {
        campo: 'clienteId',
        motivo: 'CLIENTE_INACTIVO',
      });
    }
    return this.usuarios.cambiarActivo(id, true);
  }
}

export class CorregirCorreoClienteUseCase {
  constructor(
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly sesiones: AlmacenSesionesPort,
  ) {}

  async ejecutar(id: string, email: string): Promise<Usuario> {
    const cuenta = await this.usuarios.buscarCuentaClientePorId(id);
    if (!cuenta) {
      throw new NoEncontradoError('Usuario', id);
    }
    const emailNormalizado = email.trim().toLowerCase();
    const cambiaEmail = emailNormalizado !== cuenta.email;
    if (cambiaEmail && (await this.usuarios.existeCorreo(emailNormalizado))) {
      throw new ConflictoError('Ya existe un usuario con ese correo', {
        campo: 'email',
        motivo: 'EMAIL_DUPLICADO',
      });
    }
    const usuario = await this.usuarios.actualizar(id, { email: emailNormalizado });
    if (cambiaEmail) {
      await this.sesiones.cerrarTodas(id);
    }
    return usuario;
  }
}
