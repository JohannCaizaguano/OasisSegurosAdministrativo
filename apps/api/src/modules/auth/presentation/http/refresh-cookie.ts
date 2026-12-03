import type { Request, Response } from 'express';

export const REFRESH_COOKIE = 'oasis_refresh';
const RUTA_COOKIE = '/api/v1/auth';

export function leerCookieRefresh(peticion: Request): string | undefined {
  return (peticion.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
}

/**
 * `secure` se deriva del protocolo real de la petición (`trust proxy`), no de NODE_ENV: en local
 * por HTTP sigue funcionando. Lo comparten el login, el refresco, el cambio de contraseña y la
 * aceptación de la política, que también emiten tokens.
 */
export function escribirCookieRefresh(
  peticion: Request,
  respuesta: Response,
  token: string,
  expiraEn: number,
): void {
  respuesta.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: peticion.secure,
    sameSite: 'strict',
    path: RUTA_COOKIE,
    maxAge: Math.max(0, expiraEn * 1_000 - Date.now()),
  });
}

export function limpiarCookieRefresh(peticion: Request, respuesta: Response): void {
  respuesta.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: peticion.secure,
    sameSite: 'strict',
    path: RUTA_COOKIE,
  });
}
