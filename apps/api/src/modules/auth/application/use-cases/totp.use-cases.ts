import type { ClockPort } from '../../../../shared-kernel/clock.port';
import {
  NoAutorizadoError,
  NoEncontradoError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { formatearFechaHoraCorreo, hashSha256 } from '../../domain/hash-sha256';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { AlmacenDesafiosTotpPort } from '../ports/almacen-desafios-totp.port';
import type { AlmacenSesionesPort, MetadatosSesionEntrada } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort, TokensEmitidos } from '../ports/emisor-tokens.port';
import type { HasherPort } from '../ports/hasher.port';
import type { ServicioTotpPort } from '../ports/servicio-totp.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { payloadAcceso } from './payload-sesion';

const RELOJ_SISTEMA: ClockPort = { ahora: () => new Date() };
const CANTIDAD_CODIGOS_RECUPERACION = 8;

function normalizarCodigoRecuperacion(codigo: string): string {
  return codigo.trim().toUpperCase();
}

async function encontrarIndiceCodigoRecuperacion(
  hasher: HasherPort,
  hashes: string[],
  codigo: string,
): Promise<number> {
  const normalizado = normalizarCodigoRecuperacion(codigo);
  for (let i = 0; i < hashes.length; i += 1) {
    const hash = hashes[i];
    if (hash && (await hasher.verificar(hash, normalizado))) {
      return i;
    }
  }
  return -1;
}

export class IniciarTotpUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly totp: ServicioTotpPort,
  ) {}

  async ejecutar(usuarioId: string): Promise<{ secreto: string; otpauthUrl: string }> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }

    const secreto = this.totp.generarSecreto();
    const otpauthUrl = this.totp.generarUri(usuario.email, secreto);
    await this.usuarios.guardarSecretoTotpPendiente?.(usuario.id, secreto);
    return { secreto, otpauthUrl };
  }
}

export class ConfirmarTotpUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly totp: ServicioTotpPort,
    private readonly hasher: HasherPort,
    private readonly cola?: ColaNotificacionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
  ) {}

  async ejecutar(usuarioId: string, codigo: string): Promise<{ codigosRecuperacion: string[] }> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }
    if (!usuario.totpSecreto || !this.totp.verificarCodigo(usuario.totpSecreto, codigo)) {
      throw new ValidacionError('El código TOTP no es válido', {
        motivo: 'CODIGO_TOTP_INVALIDO',
      });
    }

    const codigosRecuperacion = this.totp.generarCodigosRecuperacion(CANTIDAD_CODIGOS_RECUPERACION);
    const hashes = await Promise.all(
      codigosRecuperacion.map((c) => this.hasher.hashear(normalizarCodigoRecuperacion(c))),
    );
    await this.usuarios.activarTotp?.(usuario.id, hashes);

    await this.cola?.encolar({
      plantilla: 'aviso-cambio-totp',
      para: usuario.email,
      datos: {
        nombre: usuario.nombre,
        accion: 'ACTIVADO',
        fechaHora: formatearFechaHoraCorreo(this.clock.ahora()),
      },
    });

    return { codigosRecuperacion };
  }
}

export class DesactivarTotpUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly totp: ServicioTotpPort,
    private readonly hasher: HasherPort,
    private readonly cola?: ColaNotificacionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
  ) {}

  async ejecutar(usuarioId: string, contrasenaActual: string, codigo: string): Promise<void> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }
    if (!(await this.hasher.verificar(usuario.passwordHash, contrasenaActual))) {
      const mensaje = 'La contraseña actual no es correcta';
      throw new ValidacionError(mensaje, [{ path: ['contrasenaActual'], message: mensaje }]);
    }

    const validoTotp =
      usuario.totpSecreto !== null && this.totp.verificarCodigo(usuario.totpSecreto, codigo);
    const indiceRecuperacion = validoTotp
      ? -1
      : await encontrarIndiceCodigoRecuperacion(
          this.hasher,
          usuario.totpCodigosRecuperacion,
          codigo,
        );

    if (!validoTotp && indiceRecuperacion < 0) {
      throw new ValidacionError('El código de verificación no es válido', {
        motivo: 'CODIGO_TOTP_INVALIDO',
      });
    }

    await this.usuarios.desactivarTotp?.(usuario.id);

    await this.cola?.encolar({
      plantilla: 'aviso-cambio-totp',
      para: usuario.email,
      datos: {
        nombre: usuario.nombre,
        accion: 'DESACTIVADO',
        fechaHora: formatearFechaHoraCorreo(this.clock.ahora()),
      },
    });
  }
}

export class RegenerarCodigosTotpUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly totp: ServicioTotpPort,
    private readonly hasher: HasherPort,
    private readonly cola?: ColaNotificacionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
  ) {}

  async ejecutar(
    usuarioId: string,
    contrasenaActual: string,
    codigo: string,
  ): Promise<{ codigosRecuperacion: string[] }> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }
    if (!usuario.totpActivo || !usuario.totpSecreto) {
      throw new ValidacionError('El segundo factor TOTP no está activo', {
        motivo: 'TOTP_NO_ACTIVO',
      });
    }
    if (!(await this.hasher.verificar(usuario.passwordHash, contrasenaActual))) {
      const mensaje = 'La contraseña actual no es correcta';
      throw new ValidacionError(mensaje, [{ path: ['contrasenaActual'], message: mensaje }]);
    }
    if (!this.totp.verificarCodigo(usuario.totpSecreto, codigo)) {
      throw new ValidacionError('El código TOTP no es válido', {
        motivo: 'CODIGO_TOTP_INVALIDO',
      });
    }

    const codigosRecuperacion = this.totp.generarCodigosRecuperacion(CANTIDAD_CODIGOS_RECUPERACION);
    const hashes = await Promise.all(
      codigosRecuperacion.map((c) => this.hasher.hashear(normalizarCodigoRecuperacion(c))),
    );
    await this.usuarios.actualizarCodigosRecuperacionTotp?.(usuario.id, hashes);

    await this.cola?.encolar({
      plantilla: 'aviso-cambio-totp',
      para: usuario.email,
      datos: {
        nombre: usuario.nombre,
        accion: 'CODIGOS_REGENERADOS',
        fechaHora: formatearFechaHoraCorreo(this.clock.ahora()),
      },
    });

    return { codigosRecuperacion };
  }
}

export interface ResultadoTotpLogin {
  usuario: UsuarioCredenciales;
  tokens: TokensEmitidos;
}

export class VerificarTotpLoginUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly desafios: AlmacenDesafiosTotpPort,
    private readonly totp: ServicioTotpPort,
    private readonly hasher: HasherPort,
    private readonly emisor: EmisorTokensPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
  ) {}

  async ejecutar(
    desafioTotp: string,
    codigo: string,
    metadatos?: MetadatosSesionEntrada,
  ): Promise<ResultadoTotpLogin> {
    const desafioHash = hashSha256(desafioTotp.trim());
    const usuarioId = await this.desafios.obtenerUsuarioId(desafioHash);
    if (!usuarioId) {
      throw new NoAutorizadoError('Desafío de verificación inválido o expirado', {
        motivo: 'DESAFIO_TOTP_INVALIDO',
      });
    }

    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario || !usuario.puedeIniciarSesion() || !usuario.totpActivo || !usuario.totpSecreto) {
      await this.desafios.eliminar(desafioHash);
      throw new NoAutorizadoError('Desafío de verificación inválido o expirado', {
        motivo: 'DESAFIO_TOTP_INVALIDO',
      });
    }

    const validoTotp = this.totp.verificarCodigo(usuario.totpSecreto, codigo);
    if (!validoTotp) {
      const indice = await encontrarIndiceCodigoRecuperacion(
        this.hasher,
        usuario.totpCodigosRecuperacion,
        codigo,
      );
      if (indice < 0) {
        throw new NoAutorizadoError('Código de verificación inválido', {
          motivo: 'CODIGO_TOTP_INVALIDO',
        });
      }
      // Consume el código de recuperación de un solo uso.
      const restantes = usuario.totpCodigosRecuperacion.filter((_, idx) => idx !== indice);
      await this.usuarios.actualizarCodigosRecuperacionTotp?.(usuario.id, restantes);
    }

    await this.desafios.eliminar(desafioHash);

    const tokens = await this.emisor.emitir(payloadAcceso(usuario));
    if (metadatos) {
      await this.sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti, metadatos);
    } else {
      await this.sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti);
    }

    // D7(b): verificar que la cuenta siga activa tras abrir la sesión.
    const usuarioVigente = await this.usuarios.buscarPorId(usuario.id);
    if (!usuarioVigente || !usuarioVigente.puedeIniciarSesion()) {
      await this.sesiones.cerrar(usuario.id, tokens.familia.sid);
      throw new NoAutorizadoError('La cuenta está inactiva');
    }

    await this.usuarios.registrarUltimoIngreso(usuario.id, this.clock.ahora());
    return { usuario, tokens };
  }
}
