/**
 * D13 (HU-53): datos sintéticos de la eliminación del titular. El cliente no se borra (RN-09):
 * pierde sus datos personales y el recibo pierde la sal, así que el hash de la cadena ya no se
 * puede vincular con la persona.
 */

export const NOMBRES_ANONIMOS = 'Titular';
export const APELLIDOS_ANONIMOS = 'anonimizado';

/** Dominio reservado por la RFC 2606: nunca sale de la máquina. */
export const DOMINIO_ANONIMIZADO = 'invalid.local';

/** `ANON-<8 hex>`: irrepetible y reconocible a simple vista. */
export function identificacionAnonima(semilla: string): string {
  return `ANON-${semilla.replace(/-/g, '').slice(0, 8).toLowerCase()}`;
}

export function esIdentificacionAnonima(identificacion: string): boolean {
  return identificacion.startsWith('ANON-');
}

export function correoAnonimizado(clienteId: string): string {
  return `anonimizado+${clienteId}@${DOMINIO_ANONIMIZADO}`;
}

export interface DatosAnonimizadosCliente {
  tipoPersona: 'NATURAL';
  nombres: string;
  apellidos: string;
  razonSocial: null;
  identificacion: string;
  email: string;
  telefono: null;
  direccion: null;
  contactoAlterno: null;
  representanteLegal: null;
  busqueda: null;
  activo: false;
}

export function datosAnonimizadosCliente(
  clienteId: string,
  semilla: string,
): DatosAnonimizadosCliente {
  return {
    // ck_cliente_especializacion: sin razón social, el cliente anonimizado es persona natural.
    tipoPersona: 'NATURAL',
    nombres: NOMBRES_ANONIMOS,
    apellidos: APELLIDOS_ANONIMOS,
    razonSocial: null,
    identificacion: identificacionAnonima(semilla),
    email: correoAnonimizado(clienteId),
    telefono: null,
    direccion: null,
    contactoAlterno: null,
    representanteLegal: null,
    busqueda: null,
    activo: false,
  };
}

export interface DatosAnonimizadosUsuario {
  email: string;
  nombre: string;
  activo: false;
}

/** La cuenta del cliente se desactiva y pierde el correo y el nombre con los que se identificaba. */
export function datosAnonimizadosUsuario(clienteId: string): DatosAnonimizadosUsuario {
  return {
    email: correoAnonimizado(clienteId),
    nombre: `${NOMBRES_ANONIMOS} ${APELLIDOS_ANONIMOS}`,
    activo: false,
  };
}
