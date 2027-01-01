import type { DatosPlantilla } from '@oasis/shared';

/** Correo ya renderizado: las plantillas son puras y devuelven siempre las tres partes (D15). */
export interface Correo {
  asunto: string;
  html: string;
  texto: string;
}

/**
 * Lo que el API encola en la cola `notificaciones` (D14 y D16). No lleva los enlaces absolutos:
 * `APP_PUBLIC_URL` existe solo en el entorno del worker (ADR-023), que los compone al enviar.
 */
export type CorreoAEnviar =
  | {
      plantilla: 'cuenta-creada';
      para: string;
      datos: Omit<DatosPlantilla<'cuenta-creada'>, 'enlaceInicioSesion'> & {
        cargo?: string | null;
      };
    }
  | {
      plantilla: 'contrasena-restablecida';
      para: string;
      datos: Omit<DatosPlantilla<'contrasena-restablecida'>, 'enlaceInicioSesion'>;
    }
  | {
      plantilla: 'recuperar-contrasena';
      para: string;
      datos: Omit<DatosPlantilla<'recuperar-contrasena'>, 'enlaceRecuperacion'> & {
        token: string;
      };
    }
  | {
      plantilla: 'pago-validado';
      para: string;
      datos: Omit<DatosPlantilla<'pago-validado'>, 'enlaceVerificacion'>;
    }
  | { plantilla: 'pago-rechazado'; para: string; datos: DatosPlantilla<'pago-rechazado'> }
  | {
      plantilla: 'recordatorio-cuota';
      para: string;
      datos: Omit<DatosPlantilla<'recordatorio-cuota'>, 'enlacePortal'>;
    }
  | { plantilla: 'aviso-personal'; para: string; datos: DatosPlantilla<'aviso-personal'> }
  | {
      plantilla: 'aviso-cambio-contrasena';
      para: string;
      datos: DatosPlantilla<'aviso-cambio-contrasena'>;
    }
  | {
      plantilla: 'aviso-cambio-rol';
      para: string;
      datos: DatosPlantilla<'aviso-cambio-rol'>;
    }
  | {
      plantilla: 'aviso-cambio-totp';
      para: string;
      datos: DatosPlantilla<'aviso-cambio-totp'>;
    };

const ENTIDADES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa todo valor que entra al HTML: los datos vienen de la base y de texto libre del operador. */
export function escapar(valor: string): string {
  return valor.replace(/[&<>"']/g, (caracter) => ENTIDADES[caracter] ?? caracter);
}

/** `dd/mm/aaaa` para el correo; las plantillas no reformatean montos ni fechas (D15). */
export function fechaParaCorreo(iso: string): string {
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

/** `j***@dominio` para los logs: el destinatario no se escribe completo (D14). */
export function enmascararDestinatario(email: string): string {
  const [usuario, dominio] = email.split('@');
  if (!dominio || usuario.length === 0) {
    return '***';
  }
  return `${usuario.slice(0, 1)}***@${dominio}`;
}
