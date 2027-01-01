import { randomBytes } from 'node:crypto';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { hashSha256 } from '../../domain/hash-sha256';
import type { TokensRecuperacionPort } from '../ports/tokens-recuperacion.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';

export const EXPIRACION_RECUPERACION_MINUTOS = 30;
export const MENSAJE_RECUPERACION_NEUTRO =
  'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.';

const RELOJ_SISTEMA: ClockPort = { ahora: () => new Date() };

export interface ResultadoSolicitarRecuperacion {
  mensaje: string;
}

/**
 * HU-31 (D4): solicita un enlace de recuperación sin revelar si el correo existe o está activo.
 * Solo persiste el SHA-256 del token y encola el correo en BullMQ para no bloquear la respuesta.
 */
export class SolicitarRecuperacionUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly tokens: TokensRecuperacionPort,
    private readonly cola: ColaNotificacionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
  ) {}

  async ejecutar(email: string): Promise<ResultadoSolicitarRecuperacion> {
    const emailNormalizado = email.trim().toLowerCase();
    const usuario = await this.usuarios.buscarPorEmail(emailNormalizado);

    if (!usuario || !usuario.puedeIniciarSesion()) {
      return { mensaje: MENSAJE_RECUPERACION_NEUTRO };
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashSha256(token);
    const ahora = this.clock.ahora();
    const expiraEn = new Date(ahora.getTime() + EXPIRACION_RECUPERACION_MINUTOS * 60_000);

    await this.tokens.crear(usuario.id, tokenHash, expiraEn, ahora);
    await this.cola.encolar({
      plantilla: 'recuperar-contrasena',
      para: usuario.email,
      datos: {
        nombre: usuario.nombre,
        token,
        expiraEnMinutos: EXPIRACION_RECUPERACION_MINUTOS,
      },
    });

    return { mensaje: MENSAJE_RECUPERACION_NEUTRO };
  }
}
