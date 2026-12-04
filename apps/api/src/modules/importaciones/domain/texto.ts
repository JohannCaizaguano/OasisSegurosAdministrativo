const DIACRITICOS = /[\u0300-\u036f]/g;

/** D11: encabezado comparable (`Razón Social` = `razon_social` = `RAZON SOCIAL`). */
export function normalizarEncabezado(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(DIACRITICOS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** D11: ramo comparable por código o por nombre (`EQUIPOS_ELECTRONICOS` = `Equipos Electrónicos`). */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(DIACRITICOS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
