import { randomBytes } from 'node:crypto';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoAutorizadoError } from '../../../../shared-kernel/domain-error';
import { hashSha256 } from '../../domain/hash-sha256';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { AlmacenDesafiosTotpPort } from '../ports/almacen-desafios-totp.port';
import type { AlmacenSesionesPort, MetadatosSesionEntrada } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort, TokensEmitidos } from '../ports/emisor-tokens.port';
import type { HasherPort } from '../ports/hasher.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { payloadAcceso } from './payload-sesion';

export const TTL_DESAFIO_TOTP_SEGUNDOS = 5 * 60;

export type ResultadoLogin =
  | {
      requiereTotp: true;
      desafioTotp: string;
    }
  | {
      requiereTotp?: false;
      usuario: UsuarioCredenciales;
      tokens: TokensEmitidos;
    };

const RELOJ_SISTEMA: ClockPort = { ahora: () => new Date() };

export class LoginUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly hasher: HasherPort,
    private readonly emisor: EmisorTokensPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly clock: ClockPort = RELOJ_SISTEMA,
    private readonly desafiosTotp?: AlmacenDesafiosTotpPort,
  ) {}

  async ejecutar(
    email: string,
    password: string,
    metadatos?: MetadatosSesionEntrada,
  ): Promise<ResultadoLogin> {
    const usuario = await this.usuarios.buscarPorEmail(email.toLowerCase().trim());

    // Mismo error para usuario inexistente y contraseña incorrecta:
    // evita enumeración de cuentas.
    if (!usuario || !usuario.puedeIniciarSesion()) {
      throw new NoAutorizadoError('Credenciales inválidas');
    }

    const valida = await this.hasher.verificar(usuario.passwordHash, password);
    if (!valida) {
      throw new NoAutorizadoError('Credenciales inválidas');
    }

    // HU-52: si el ADMIN tiene TOTP activo, no abrir sesión todavía; emitir desafío de 5 minutos.
    if (usuario.rol === 'ADMIN' && usuario.totpActivo && this.desafiosTotp) {
      const desafioTotp = randomBytes(32).toString('base64url');
      await this.desafiosTotp.guardar(
        hashSha256(desafioTotp),
        usuario.id,
        TTL_DESAFIO_TOTP_SEGUNDOS,
      );
      return { requiereTotp: true, desafioTotp };
    }

    const tokens = await this.emisor.emitir(payloadAcceso(usuario));

    if (metadatos) {
      await this.sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti, metadatos);
    } else {
      await this.sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti);
    }

    // D7(b): si la cuenta fue desactivada mientras se verificaba la contraseña o abría la sesión,
    // revocar la sesión recién creada y rechazar el ingreso.
    const usuarioVigente = await this.usuarios.buscarPorId(usuario.id);
    if (!usuarioVigente || !usuarioVigente.puedeIniciarSesion()) {
      await this.sesiones.cerrar(usuario.id, tokens.familia.sid);
      throw new NoAutorizadoError('La cuenta está inactiva');
    }

    // HU-62: registrar fecha y hora del último ingreso exitoso.
    await this.usuarios.registrarUltimoIngreso(usuario.id, this.clock.ahora());

    return { usuario, tokens };
  }
}
