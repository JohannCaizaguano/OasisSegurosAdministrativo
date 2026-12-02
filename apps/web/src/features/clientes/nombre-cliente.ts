import type { Cliente } from '@oasis/shared';

/** Nombre visible de un cliente: razón social o nombres y apellidos. */
export function nombreCliente(
  cliente: Pick<Cliente, 'nombres' | 'apellidos' | 'razonSocial'>,
): string {
  return cliente.razonSocial ?? [cliente.nombres, cliente.apellidos].filter(Boolean).join(' ');
}

/** Iniciales del avatar: dos letras como máximo y «?» cuando no hay nombre. */
export function inicialesDe(texto: string): string {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const iniciales = palabras.slice(0, 2).map((palabra) => palabra.charAt(0).toUpperCase());
  return iniciales.join('') || '?';
}

/** Avatar de la fila: círculo para personas y cuadrado para sociedades (manda la razón social). */
export function avatarCliente(cliente: Pick<Cliente, 'nombres' | 'apellidos' | 'razonSocial'>): {
  texto: string;
  forma: 'circulo' | 'cuadrado';
} {
  return {
    texto: inicialesDe(nombreCliente(cliente)),
    forma: cliente.razonSocial ? 'cuadrado' : 'circulo',
  };
}

/** Nombre del tipo de identificación para mostrarlo junto al número. */
export const NOMBRES_IDENTIFICACION: Record<Cliente['tipoIdentificacion'], string> = {
  CEDULA: 'Cédula',
  RUC: 'RUC',
  PASAPORTE: 'Pasaporte',
};
