import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { PayloadAccess } from '../ports/emisor-tokens.port';

/** Claims del access token: `dc` y `pp` reflejan el estado actual de la cuenta (D2 y D4). */
export function payloadAcceso(usuario: UsuarioCredenciales): PayloadAccess {
  return {
    sub: usuario.id,
    email: usuario.email,
    rol: usuario.rol,
    clienteId: usuario.clienteId,
    debeCambiarContrasena: usuario.debeCambiarContrasena,
    politicaPendiente: usuario.politicaPendiente,
  };
}
