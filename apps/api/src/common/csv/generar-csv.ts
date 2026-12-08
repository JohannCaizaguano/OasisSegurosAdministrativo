const PREFIJOS_FORMULA = new Set(['=', '+', '-', '@', '\t', '\r']);

export type ValorCeldaCsv = string | number | boolean | null | undefined;

function escaparCelda(valor: ValorCeldaCsv): string {
  if (valor === null || valor === undefined) {
    return '';
  }
  let texto = String(valor);
  if (texto.length > 0 && PREFIJOS_FORMULA.has(texto[0] ?? '')) {
    texto = `'${texto}`;
  }
  if (texto.includes(';') || texto.includes('"') || texto.includes('\n') || texto.includes('\r')) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/**
 * Genera un CSV seguro para Excel en español: BOM UTF-8, separador `;`,
 * escape de comillas y neutralización de inyección de fórmulas (DI-3).
 */
export function generarCsvSeguro(
  encabezados: readonly string[],
  filas: ReadonlyArray<readonly ValorCeldaCsv[]>,
): string {
  const lineaEncabezados = encabezados.map((encabezado) => escaparCelda(encabezado)).join(';');
  const lineasFilas = filas.map((fila) => fila.map((celda) => escaparCelda(celda)).join(';'));
  return `\uFEFF${[lineaEncabezados, ...lineasFilas].join('\r\n')}`;
}
