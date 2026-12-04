import type { Rol } from '@oasis/shared';

/** Nunca se muestra el enum crudo (ADMIN, OPERADOR). */
export const ROL_EN_PALABRAS: Record<Rol, string> = {
  ADMIN: 'Administrador',
  OPERADOR: 'Operador',
  CLIENTE: 'Cliente',
};

export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? [partes[0], partes[partes.length - 1]] : partes;
  return letras.map((parte) => parte.charAt(0).toUpperCase()).join('') || '?';
}
