import type { CrearCuentaClienteInput } from '@oasis/shared';

import {
  ConflictoError,
  NoEncontradoError,
  ReglaNegocioError,
} from '../../../../shared-kernel/domain-error';
import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { HasherPort } from '../../../auth/application/ports/hasher.port';
import { enmascararDestinatario } from '../../../notificaciones/domain/correo';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { GeneradorContrasenaPort } from '../../../usuarios/application/ports/generador-contrasena.port';
import type { UsuariosRepositoryPort } from '../../../usuarios/application/ports/usuarios.repository.port';
import type { Usuario } from '../../../usuarios/domain/usuario';
import type { ClientesRepositoryPort } from '../ports/clientes.repository.port';

export interface CuentaClienteCreada {
  usuario: Usuario;
  contrasenaTemporal: string;
  correoEnviado: boolean;
}

/**
 * HU-05 (D1): crea la cuenta CLIENTE de un cliente con contraseña temporal, que se responde una
 * sola vez. El correo con la contraseña se encola después de crear la cuenta.
 */
export class CrearCuentaClienteUseCase {
  constructor(
    private readonly clientes: ClientesRepositoryPort,
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly generador: GeneradorContrasenaPort,
    private readonly hasher: HasherPort,
    private readonly cola: ColaNotificacionesPort,
    private readonly registro: RegistroAplicacion,
  ) {}

  async ejecutar(clienteId: string, datos: CrearCuentaClienteInput): Promise<CuentaClienteCreada> {
    const cliente = await this.clientes.buscarPorId(clienteId);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', clienteId);
    }
    if (!cliente.activo) {
      throw new ReglaNegocioError('Reactívelo antes de crear su cuenta', {
        campo: 'clienteId',
        motivo: 'CLIENTE_INACTIVO',
      });
    }
    if (await this.usuarios.buscarPorClienteId(clienteId)) {
      throw new ConflictoError('El cliente ya tiene una cuenta', {
        campo: 'clienteId',
        motivo: 'CUENTA_EXISTENTE',
      });
    }

    const email = (datos.email ?? cliente.email).trim().toLowerCase();
    if (await this.usuarios.existeCorreo(email)) {
      throw new ConflictoError('Ese correo ya lo usa otra cuenta', {
        campo: 'email',
        motivo: 'EMAIL_DUPLICADO',
      });
    }

    const contrasenaTemporal = this.generador.generar();
    const passwordHash = await this.hasher.hashear(contrasenaTemporal);
    const usuario = await this.usuarios.crearCuentaCliente({
      email,
      nombre: cliente.nombreCompleto,
      clienteId,
      passwordHash,
    });

    const correoEnviado = await this.encolarCuentaCreada(
      email,
      cliente.nombreCompleto,
      contrasenaTemporal,
    );
    return { usuario, contrasenaTemporal, correoEnviado };
  }

  /** D1: el correo es un extra; si no sale, la cuenta sigue creada y la contraseña se entrega aparte. */
  private async encolarCuentaCreada(
    email: string,
    nombre: string,
    contrasenaTemporal: string,
  ): Promise<boolean> {
    const destinatario = email.trim();
    if (destinatario.length === 0) {
      this.registro.info(
        { motivo: 'SIN_CORREO' },
        'Cuenta de cliente creada sin correo: entregue la contraseña temporal por otro medio',
      );
      return false;
    }
    try {
      await this.cola.encolar({
        plantilla: 'cuenta-creada',
        para: destinatario,
        datos: { nombre, email: destinatario, contrasenaTemporal },
      });
      return true;
    } catch (error: unknown) {
      this.registro.error(
        { err: error, para: enmascararDestinatario(destinatario) },
        'No se pudo encolar el correo de la cuenta creada',
      );
      return false;
    }
  }
}
