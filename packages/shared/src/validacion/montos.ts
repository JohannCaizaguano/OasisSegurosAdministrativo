/**
 * D11 de S6: monto de la plantilla de importación en el formato canónico (`1234.50`). Acepta
 * `1.234,50`, `1234,50`, `1234.50`, un `$` delante y el número que entrega Excel. Lo que no
 * reconoce lo devuelve tal cual para que el esquema de monto lo rechace con su mensaje.
 */
export function normalizarMontoImportado(valor: unknown): unknown {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return valor.toFixed(2);
  }
  if (typeof valor !== 'string') return valor;
  const texto = valor.trim().replace(/^\$/, '').replace(/\s+/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(texto)) {
    return texto.replace(/\./g, '').replace(',', '.');
  }
  if (/^\d+(,\d{1,2})$/.test(texto)) {
    return texto.replace(',', '.');
  }
  return texto;
}
