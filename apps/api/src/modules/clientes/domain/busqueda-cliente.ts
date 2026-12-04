import { normalizarBusqueda } from '@oasis/shared';

export interface CamposBuscablesCliente {
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
  identificacion: string;
  email: string;
}

/**
 * D8 de S6: mismo orden y mismos campos que el backfill de la migración, para que la escritura y
 * la búsqueda usen la misma forma normalizada.
 */
export function textoDeBusqueda(campos: CamposBuscablesCliente): string {
  return normalizarBusqueda(
    [campos.nombres, campos.apellidos, campos.razonSocial, campos.identificacion, campos.email]
      .filter((valor): valor is string => Boolean(valor))
      .join(' '),
  );
}
