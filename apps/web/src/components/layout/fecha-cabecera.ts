const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

const PARTES = new Intl.DateTimeFormat('es-EC', {
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
  timeZone: 'America/Guayaquil',
});

/** «lunes 30 nov», con el día de Guayaquil (la abreviatura del mes no lleva punto). */
export function fechaCorta(ahora: Date): string {
  const partes = Object.fromEntries(
    PARTES.formatToParts(ahora).map((parte) => [parte.type, parte.value]),
  );
  return `${partes.weekday} ${partes.day} ${MESES[Number(partes.month) - 1]}`;
}
