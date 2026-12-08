import { NoAutorizadoError } from '../../../../shared-kernel/domain-error';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { AlmacenSesionesPort, MetadatosSesionEntrada } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort, TokensEmitidos } from '../ports/emisor-tokens.port';
import type { HasherPort } from '../ports/hasher.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { payloadAcceso } from './payload-sesion';

export interface ResultadoLogin {
  usuario: UsuarioCredenciales;
  tokens: TokensEmitidos;
}

export class LoginUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly hasher: HasherPort,
    private readonly emisor: EmisorTokensPort,
    private readonly sesiones: AlmacenSesionesPort,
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

    const tokens = await this.emisor.emitir(payloadAcceso(usuario));

    if (metadatos) {
      await this.sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti, metadatos);
    } else {
      await this.sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti);
    }

    return { usuario, tokens };
  }
}
