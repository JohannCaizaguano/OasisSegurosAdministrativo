const FORMATO_GUAYAQUIL = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' });

/** Fecha civil (`aaaa-mm-dd`) de un instante en Ecuador continental. */
export function fechaEnGuayaquil(instante: Date): string {
  return FORMATO_GUAYAQUIL.format(instante);
}

const UN_DIA_MS = 86_400_000;

/** El serie de Excel cuenta los días desde el 30/12/1899 (incluye el 29/02/1900 ficticio). */
const ORIGEN_SERIE_EXCEL = Date.UTC(1899, 11, 30);

/** D11: número de serie de una celda de fecha de Excel → `aaaa-mm-dd`. */
export function serieExcelAISO(serie: number): string {
  return new Date(ORIGEN_SERIE_EXCEL + Math.trunc(serie) * UN_DIA_MS).toISOString().slice(0, 10);
}

/** D11: `dd/mm/aaaa` de la plantilla → `aaaa-mm-dd`. El calendario lo valida el esquema. */
export function ddmmaaaaAISO(texto: string): string {
  const [dia, mes, anio] = texto.split('/');
  return `${anio}-${mes}-${dia}`;
}
