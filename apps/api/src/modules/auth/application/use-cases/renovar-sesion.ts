import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort, TokensEmitidos } from '../ports/emisor-tokens.port';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import { payloadAcceso } from './payload-sesion';

export interface ResultadoSesionRenovada {
  usuario: UsuarioCredenciales;
  tokens: TokensEmitidos;
}

/**
 * Emite una familia nueva y reemplaza la sesión anterior (D2 y D4: «emite tokens nuevos»). El
 * access token viejo sigue llevando los claims anteriores, así que se cierra su sesión.
 */
export async function renovarSesion(
  emisor: EmisorTokensPort,
  sesiones: AlmacenSesionesPort,
  usuario: UsuarioCredenciales,
  sidAnterior: string,
): Promise<TokensEmitidos> {
  const tokens = await emisor.emitir(payloadAcceso(usuario));
  await sesiones.abrir(usuario.id, tokens.familia.sid, tokens.refreshJti);
  await sesiones.cerrar(usuario.id, sidAnterior);
  return tokens;
}
