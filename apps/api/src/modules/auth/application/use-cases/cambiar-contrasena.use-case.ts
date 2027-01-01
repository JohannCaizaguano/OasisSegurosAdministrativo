import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError, ValidacionError } from '../../../../shared-kernel/domain-error';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { formatearFechaHoraCorreo } from '../../domain/hash-sha256';
import { ValidadorContrasenaFuerte, esRolPersonal } from '../../domain/validador-contrasena-fuerte';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort } from '../ports/emisor-tokens.port';
import type { HasherPort } from '../ports/hasher.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { renovarSesion, type ResultadoSesionRenovada } from './renovar-sesion';

const RELOJ_SISTEMA: ClockPort = { ahora: () => new Date() };

export class CambiarContrasenaUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly hasher: HasherPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly emisor: EmisorTokensPort,
    private readonly cola?: ColaNotificacionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
    private readonly validadorContrasena: ValidadorContrasenaFuerte = new ValidadorContrasenaFuerte(),
  ) {}

  async ejecutar(
    usuarioId: string,
    sidVigente: string,
    actual: string,
    nueva: string,
  ): Promise<ResultadoSesionRenovada> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }
    if (!(await this.hasher.verificar(usuario.passwordHash, actual))) {
      const mensaje = 'La contraseña actual no es correcta';
      // Mismo formato que los issues de Zod: la SPA lo muestra en el campo.
      throw new ValidacionError(mensaje, [{ path: ['actual'], message: mensaje }]);
    }
    if (esRolPersonal(usuario.rol)) {
      this.validadorContrasena.validar(nueva, [usuario.email, usuario.nombre], 'nuevaContrasena');
    }
    const hashNuevo = await this.hasher.hashear(nueva);
    // Primero las sesiones: si Redis falla, la contraseña no cambia y nada queda a medias.
    await this.sesiones.cerrarDemas(usuarioId, sidVigente);
    await this.usuarios.actualizarPasswordHash(usuarioId, hashNuevo, false);
    usuario.marcarContrasenaCambiada();
    // D2: tokens nuevos sin el claim `dc`; el access token anterior deja de valer.
    const tokens = await renovarSesion(this.emisor, this.sesiones, usuario, sidVigente);
    await this.cola?.encolar({
      plantilla: 'aviso-cambio-contrasena',
      para: usuario.email,
      datos: {
        nombre: usuario.nombre,
        fechaHora: formatearFechaHoraCorreo(this.clock.ahora()),
        origen: 'Cambio de contraseña',
      },
    });
    return { usuario, tokens };
  }
}
