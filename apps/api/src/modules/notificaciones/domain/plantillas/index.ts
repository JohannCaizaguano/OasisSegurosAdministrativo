import type { Correo, CorreoAEnviar } from '../correo';
import { avisoCambioContrasena } from './aviso-cambio-contrasena';
import { avisoCambioRol } from './aviso-cambio-rol';
import { avisoCambioTotp } from './aviso-cambio-totp';
import { avisoPersonal } from './aviso-personal';
import { contrasenaRestablecida } from './contrasena-restablecida';
import { cuentaCreada } from './cuenta-creada';
import { pagoRechazado } from './pago-rechazado';
import { pagoValidado } from './pago-validado';
import { recordatorioCuota } from './recordatorio-cuota';
import { recuperarContrasena } from './recuperar-contrasena';

/** Rutas públicas del SPA que usan los enlaces de los correos. */
export const RUTA_INICIO_SESION = '/login';
export const RUTA_VERIFICACION = '/recibos/verificar';
export const RUTA_PORTAL = '/portal/polizas';
export const RUTA_RESTABLECER = '/restablecer';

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
    case 'recuperar-contrasena':
      return recuperarContrasena(
        {
          nombre: trabajo.datos.nombre,
          expiraEnMinutos: trabajo.datos.expiraEnMinutos,
          enlaceRecuperacion: `${appPublicUrl}${RUTA_RESTABLECER}#token=${trabajo.datos.token}`,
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
    case 'recordatorio-cuota':
      return recordatorioCuota(
        {
          ...trabajo.datos,
          enlacePortal: `${appPublicUrl}${RUTA_PORTAL}`,
        },
        appPublicUrl,
      );
    case 'aviso-personal': {
      const enlace = trabajo.datos.enlace?.startsWith('/')
        ? `${appPublicUrl}${trabajo.datos.enlace}`
        : trabajo.datos.enlace;
      return avisoPersonal({ ...trabajo.datos, enlace }, appPublicUrl);
    }
    case 'aviso-cambio-contrasena':
      return avisoCambioContrasena(trabajo.datos, appPublicUrl);
    case 'aviso-cambio-rol':
      return avisoCambioRol(trabajo.datos, appPublicUrl);
    case 'aviso-cambio-totp':
      return avisoCambioTotp(trabajo.datos, appPublicUrl);
  }
}
