import type {
  AceptarPoliticaInput,
  CambiarContrasenaInput,
  LoginInput,
  LoginResponse,
  SesionActual,
} from '@oasis/shared';

import { api } from '@/lib/api-client';

export const authApi = {
  login: (datos: LoginInput) => api.post<LoginResponse>('/auth/login', datos),
  logout: () => api.post<void>('/auth/logout'),
  /** D2 y D4 de S6: la sesión trae si faltan la contraseña nueva o la política. */
  me: () => api.get<SesionActual>('/auth/me'),
  refrescar: () => api.post<LoginResponse>('/auth/refresh'),
  // Los tres devuelven tokens nuevos: el cambio limpia el aviso `dc` y la aceptación, el `pp`.
  cambiarContrasena: (datos: CambiarContrasenaInput) =>
    api.post<LoginResponse>('/auth/cambiar-contrasena', datos),
  aceptarPolitica: (datos: AceptarPoliticaInput) =>
    api.post<LoginResponse>('/politica/aceptar', datos),
};
