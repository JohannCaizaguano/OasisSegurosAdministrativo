const DIACRITICOS = /[\u0300-\u036f]/g;

/**
 * D8 de S6: la misma forma para escribir `Cliente.busqueda` y para buscar. Quita los diacríticos,
 * pasa a minúsculas, colapsa los espacios y devuelve `''` cuando no hay texto.
 */
export function normalizarBusqueda(texto: string | null | undefined): string {
  if (!texto) return '';
  return texto.normalize('NFD').replace(DIACRITICOS, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
