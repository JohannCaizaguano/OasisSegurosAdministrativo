/** Días civiles desde el 1/1/1970 de una fecha `aaaa-mm-dd`, sin la zona horaria del navegador. */
function diaCivil(fecha: string): number {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return Date.UTC(anio, mes - 1, dia) / 86_400_000;
}

/** Parte de la vigencia ya transcurrida (0 a 1) a la fecha `hoy` de Guayaquil. */
export function transcursoVigencia(inicio: string, fin: string, hoy: string): number {
  const duracion = diaCivil(fin) - diaCivil(inicio);
  if (duracion <= 0) {
    return 1;
  }
  return Math.min(Math.max((diaCivil(hoy) - diaCivil(inicio)) / duracion, 0), 1);
}

/** «12 meses» o «20 días»: meses civiles completos entre las dos fechas; días si no llega a uno. */
export function duracionVigencia(inicio: string, fin: string): string {
  const [anioI, mesI, diaI] = inicio.split('-').map(Number);
  const [anioF, mesF, diaF] = fin.split('-').map(Number);
  const meses = (anioF - anioI) * 12 + (mesF - mesI) - (diaF < diaI ? 1 : 0);
  if (meses >= 1) {
    return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  }
  const dias = Math.round(diaCivil(fin) - diaCivil(inicio));
  return `${dias} ${dias === 1 ? 'día' : 'días'}`;
}
