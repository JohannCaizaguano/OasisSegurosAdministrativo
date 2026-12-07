import type { Correo, CorreoAEnviar } from '../correo';
import { contrasenaRestablecida } from './contrasena-restablecida';
import { cuentaCreada } from './cuenta-creada';
import { pagoRechazado } from './pago-rechazado';
import { pagoValidado } from './pago-validado';

/** Rutas públicas del SPA que usan los enlaces de los correos. */
export const RUTA_INICIO_SESION = '/login';
export const RUTA_VERIFICACION = '/recibos/verificar';

/**
 * Compone el correo final: agrega los enlaces absolutos con `APP_PUBLIC_URL` del worker (ADR-023)
 * y renderiza la plantilla. La unión discriminada garantiza que cada plantilla reciba sus datos.
 */
export function componerCorreo(trabajo: CorreoAEnviar, appPublicUrl: string): Correo {
  switch (trabajo.plantilla) {
    case 'cuenta-creada':
      return cuentaCreada(
        {
          ...trabajo.datos,
          enlaceInicioSesion: `${appPublicUrl}${RUTA_INICIO_SESION}`,
        },
        appPublicUrl,
      );
    case 'contrasena-restablecida':
      return contrasenaRestablecida(
        {
          ...trabajo.datos,
          enlaceInicioSesion: `${appPublicUrl}${RUTA_INICIO_SESION}`,
        },
        appPublicUrl,
      );
    case 'pago-validado':
      return pagoValidado(
        {
          ...trabajo.datos,
          enlaceVerificacion: `${appPublicUrl}${RUTA_VERIFICACION}/${trabajo.datos.codigoRecibo}`,
        },
        appPublicUrl,
      );
    case 'pago-rechazado':
      return pagoRechazado(trabajo.datos, appPublicUrl);
  }
}
