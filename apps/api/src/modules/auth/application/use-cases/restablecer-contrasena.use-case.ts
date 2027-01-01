import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { ValidacionError } from '../../../../shared-kernel/domain-error';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { formatearFechaHoraCorreo, hashSha256 } from '../../domain/hash-sha256';
import { ValidadorContrasenaFuerte, esRolPersonal } from '../../domain/validador-contrasena-fuerte';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { HasherPort } from '../ports/hasher.port';
import type { TokensRecuperacionPort } from '../ports/tokens-recuperacion.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';

const RELOJ_SISTEMA: ClockPort = { ahora: () => new Date() };
const MENSAJE_TOKEN_INVALIDO = 'El enlace de recuperación es inválido o ha expirado';

/**
 * HU-31 (D4) y HU-52: restablece la contraseña usando un token de un solo uso (SHA-256),
 * valida fortaleza con zxcvbn-ts para el personal, cierra todas las sesiones activas, registra
 * la auditoría `RESTABLECER` y encola el aviso de seguridad.
 */
export class RestablecerContrasenaUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly tokens: TokensRecuperacionPort,
    private readonly hasher: HasherPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly cola?: ColaNotificacionesPort,
    private readonly auditoria?: RegistrarAccionUseCase,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
    private readonly validadorContrasena: ValidadorContrasenaFuerte = new ValidadorContrasenaFuerte(),
  ) {}

  async ejecutar(
    token: string,
    nuevaContrasena: string,
    ip?: string | null,
    requestId?: string | null,
  ): Promise<{ mensaje: string }> {
    const tokenLimpio = token.trim();
    if (!tokenLimpio) {
      throw new ValidacionError(MENSAJE_TOKEN_INVALIDO, { motivo: 'TOKEN_INVALIDO' });
    }

    const tokenHash = hashSha256(tokenLimpio);
    const registro = await this.tokens.buscarPorHash(tokenHash);
    const ahora = this.clock.ahora();

    if (!registro || registro.usadoEn !== null || registro.expiraEn.getTime() <= ahora.getTime()) {
      throw new ValidacionError(MENSAJE_TOKEN_INVALIDO, { motivo: 'TOKEN_INVALIDO' });
    }

    const usuario = await this.usuarios.buscarPorId(registro.usuarioId);
    if (!usuario || !usuario.puedeIniciarSesion()) {
      throw new ValidacionError(MENSAJE_TOKEN_INVALIDO, { motivo: 'TOKEN_INVALIDO' });
    }

    // HU-52: validar fortaleza antes de consumir el token para permitir reintentos con clave fuerte.
    if (esRolPersonal(usuario.rol)) {
      this.validadorContrasena.validar(
        nuevaContrasena,
        [usuario.email, usuario.nombre],
        'nuevaContrasena',
      );
    }

    const marcado = await this.tokens.marcarUsado(registro.id, ahora);
    if (!marcado) {
      throw new ValidacionError(MENSAJE_TOKEN_INVALIDO, { motivo: 'TOKEN_INVALIDO' });
    }

    const passwordHash = await this.hasher.hashear(nuevaContrasena);
    await this.usuarios.actualizarPasswordHash(usuario.id, passwordHash, false);
    await this.sesiones.cerrarTodas(usuario.id);

    await this.auditoria?.ejecutar({
      usuarioId: usuario.id,
      accion: 'RESTABLECER',
      entidad: 'Usuario',
      entidadId: usuario.id,
      ip: ip ?? null,
      detalle: {
        metodo: 'POST',
        ruta: '/auth/restablecer',
        requestId: requestId ?? null,
      },
    });

    await this.cola?.encolar({
      plantilla: 'aviso-cambio-contrasena',
      para: usuario.email,
      datos: {
        nombre: usuario.nombre,
        fechaHora: formatearFechaHoraCorreo(ahora),
        origen: 'Recuperación de contraseña',
      },
    });

    return { mensaje: 'Contraseña restablecida correctamente.' };
  }
}
