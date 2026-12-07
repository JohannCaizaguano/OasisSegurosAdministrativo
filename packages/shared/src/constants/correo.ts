/** D15: plantillas de correo que renderiza el worker; el API solo encola la plantilla y sus datos. */
export const PLANTILLAS_CORREO = [
  'cuenta-creada',
  'contrasena-restablecida',
  'pago-validado',
  'pago-rechazado',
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
}

export type DatosPlantilla<P extends PlantillaCorreo> = DatosPlantillas[P];
