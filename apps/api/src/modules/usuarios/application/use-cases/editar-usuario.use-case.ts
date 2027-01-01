import type { ActualizarUsuarioInput } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import {
  ConflictoError,
  NoEncontradoError,
  ReglaNegocioError,
} from '../../../../shared-kernel/domain-error';
import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import { formatearFechaHoraCorreo } from '../../../auth/domain/hash-sha256';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { Usuario } from '../../domain/usuario';
import type {
  DatosActualizarUsuario,
  UsuariosRepositoryPort,
} from '../ports/usuarios.repository.port';

const RELOJ_SISTEMA: ClockPort = { ahora: () => new Date() };

export class EditarUsuarioUseCase {
  constructor(
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly cola?: ColaNotificacionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
  ) {}

  async ejecutar(actorId: string, id: string, datos: ActualizarUsuarioInput): Promise<Usuario> {
    const existente = await this.usuarios.buscarPorId(id);
    if (!existente) {
      throw new NoEncontradoError('Usuario', id);
    }

    const emailNormalizado =
      datos.email !== undefined ? datos.email.trim().toLowerCase() : undefined;
    const cambiaEmail = emailNormalizado !== undefined && emailNormalizado !== existente.email;
    if (cambiaEmail && (await this.usuarios.existeCorreo(emailNormalizado))) {
      throw new ConflictoError('Ya existe un usuario con ese correo', {
        campo: 'email',
        motivo: 'EMAIL_DUPLICADO',
      });
    }

    const datosActualizar: DatosActualizarUsuario = {
      ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
      ...(emailNormalizado !== undefined ? { email: emailNormalizado } : {}),
      ...(datos.rol !== undefined ? { rol: datos.rol } : {}),
      ...(datos.cargo !== undefined
        ? { cargo: datos.cargo?.trim() ? datos.cargo.trim() : null }
        : {}),
    };

    const cambiaRol = datos.rol !== undefined && datos.rol !== existente.rol;
    if (cambiaRol) {
      if (id === actorId) {
        throw new ReglaNegocioError('No puede cambiar su propio rol', {
          motivo: 'AUTO_MODIFICACION',
        });
      }
      const resultado = await this.usuarios.actualizarSiNoEsUltimoAdmin(id, datosActualizar);
      if (resultado === 'ultimo-admin') {
        throw new ReglaNegocioError('No se puede quitar el rol al último administrador activo', {
          motivo: 'ULTIMO_ADMIN',
        });
      }
      await this.sesiones.cerrarTodas(id);
      const actualizado = await this.releer(id);
      await this.cola?.encolar({
        plantilla: 'aviso-cambio-rol',
        para: actualizado.email,
        datos: {
          nombre: actualizado.nombre,
          rolAnterior: existente.rol,
          rolNuevo: actualizado.rol,
          fechaHora: formatearFechaHoraCorreo(this.clock.ahora()),
        },
      });
      return actualizado;
    } else {
      await this.usuarios.actualizar(id, datosActualizar);
      if (cambiaEmail) {
        await this.sesiones.cerrarTodas(id);
      }
    }
    return this.releer(id);
  }

  private async releer(id: string): Promise<Usuario> {
    const usuario = await this.usuarios.buscarPorId(id);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', id);
    }
    return usuario;
  }
}
