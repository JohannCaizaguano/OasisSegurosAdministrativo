import type {
  AceptarPoliticaInput,
  ActualizarMiPerfilPersonalInput,
  CambiarContrasenaInput,
  ConfirmarTotpInput,
  DesactivarTotpInput,
  LoginInput,
  LoginResponse,
  RegenerarCodigosTotpInput,
  RestablecerContrasenaInput,
  SesionActiva,
  SesionActual,
  SolicitarRecuperacionInput,
  UsuarioSesion,
  VerificarTotpLoginInput,
} from '@oasis/shared';

import { api } from '@/lib/api-client';

export interface DesafioTotpResponse {
  requiereTotp: true;
  desafioTotp: string;
}

export type RespuestaLogin = LoginResponse | DesafioTotpResponse;

export function esDesafioTotp(respuesta: RespuestaLogin): respuesta is DesafioTotpResponse {
  return 'requiereTotp' in respuesta && respuesta.requiereTotp === true;
}

export interface MensajeRespuesta {
  mensaje: string;
}

export interface IniciarTotpRespuesta {
  secreto: string;
  otpauthUrl: string;
}

export interface CodigosRecuperacionRespuesta {
  codigosRecuperacion: string[];
}

export const authApi = {
  login: (datos: LoginInput) => api.post<RespuestaLogin>('/auth/login', datos),
  logout: () => api.post<void>('/auth/logout'),
  /** D2 y D4 de S6: la sesión trae si faltan la contraseña nueva o la política. */
  me: () => api.get<SesionActual>('/auth/me'),
  refrescar: () => api.post<LoginResponse>('/auth/refresh'),
  // Los tres devuelven tokens nuevos: el cambio limpia el aviso `dc` y la aceptación, el `pp`.
  cambiarContrasena: (datos: CambiarContrasenaInput) =>
    api.post<LoginResponse>('/auth/cambiar-contrasena', datos),
  aceptarPolitica: (datos: AceptarPoliticaInput) =>
    api.post<LoginResponse>('/politica/aceptar', datos),
  actualizarMiPerfil: (datos: ActualizarMiPerfilPersonalInput) =>
    api.patch<UsuarioSesion>('/auth/mi-perfil', datos),
  sesiones: () => api.get<SesionActiva[]>('/auth/sesiones'),
  cerrarSesionActiva: (sid: string) =>
    api.delete<void>(`/auth/sesiones/${encodeURIComponent(sid)}`),
  cerrarOtrasSesiones: () => api.delete<void>('/auth/sesiones/otras'),
  /** HU-31: recuperación de contraseña por correo. */
  solicitarRecuperacion: (datos: SolicitarRecuperacionInput) =>
    api.post<MensajeRespuesta>('/auth/recuperar', datos),
  restablecerContrasena: (datos: RestablecerContrasenaInput) =>
    api.post<MensajeRespuesta>('/auth/restablecer', datos),
  /** HU-52: segundo factor TOTP para cuentas ADMIN. */
  verificarTotpLogin: (datos: VerificarTotpLoginInput) =>
    api.post<LoginResponse>('/auth/totp/verificar-login', datos),
  iniciarTotp: () => api.post<IniciarTotpRespuesta>('/auth/totp/iniciar'),
  confirmarTotp: (datos: ConfirmarTotpInput) =>
    api.post<CodigosRecuperacionRespuesta>('/auth/totp/confirmar', datos),
  desactivarTotp: (datos: DesactivarTotpInput) =>
    api.post<{ totpActivo: false }>('/auth/totp/desactivar', datos),
  regenerarCodigosTotp: (datos: RegenerarCodigosTotpInput) =>
    api.post<CodigosRecuperacionRespuesta>('/auth/totp/regenerar-codigos', datos),
};
