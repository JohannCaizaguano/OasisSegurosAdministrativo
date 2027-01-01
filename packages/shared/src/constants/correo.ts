/** D15: plantillas de correo que renderiza el worker; el API solo encola la plantilla y sus datos. */
export const PLANTILLAS_CORREO = [
  'cuenta-creada',
  'contrasena-restablecida',
  'recuperar-contrasena',
  'pago-validado',
  'pago-rechazado',
  'recordatorio-cuota',
  'aviso-personal',
  'aviso-cambio-contrasena',
  'aviso-cambio-rol',
  'aviso-cambio-totp',
] as const;
export type PlantillaCorreo = (typeof PLANTILLAS_CORREO)[number];

/** Datos de cada plantilla (D15 y D16); el worker los escapa al renderizar. */
export interface DatosPlantillas {
  'cuenta-creada': {
    nombre: string;
    email: string;
    contrasenaTemporal: string;
    enlaceInicioSesion: string;
  };
  'contrasena-restablecida': {
    nombre: string;
    email: string;
    contrasenaTemporal: string;
    enlaceInicioSesion: string;
  };
  'recuperar-contrasena': {
    nombre: string;
    enlaceRecuperacion: string;
    expiraEnMinutos: number;
  };
  'pago-validado': {
    nombre: string;
    numeroPoliza: string;
    monto: string;
    fechaPago: string;
    codigoRecibo: string;
    enlaceVerificacion: string;
  };
  'pago-rechazado': {
    nombre: string;
    numeroPoliza: string;
    monto: string;
    fechaPago: string;
    motivo: string;
  };
  'recordatorio-cuota': {
    nombre: string;
    numeroPoliza: string;
    numeroCuota: number;
    montoPendiente: string;
    fechaVencimiento: string;
    enlacePortal: string;
  };
  'aviso-personal': {
    asunto: string;
    titulo: string;
    mensaje: string;
    enlace?: string;
  };
  'aviso-cambio-contrasena': {
    nombre: string;
    fechaHora: string;
    origen?: string;
  };
  'aviso-cambio-rol': {
    nombre: string;
    rolAnterior: string;
    rolNuevo: string;
    fechaHora: string;
  };
  'aviso-cambio-totp': {
    nombre: string;
    accion: 'ACTIVADO' | 'DESACTIVADO' | 'CODIGOS_REGENERADOS';
    fechaHora: string;
  };
}

export type DatosPlantilla<P extends PlantillaCorreo> = DatosPlantillas[P];
