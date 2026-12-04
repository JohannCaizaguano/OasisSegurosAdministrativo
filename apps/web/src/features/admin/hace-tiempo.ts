import { fechaEnGuayaquil } from '@oasis/shared';

const MS_POR_DIA = 86_400_000;

function diaUtc(fecha: string): number {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return Date.UTC(anio, mes - 1, dia);
}

/** «hoy», «ayer», «hace 5 días», «hace 2 meses»: días de calendario de Guayaquil hasta `hoy`. */
export function haceTiempo(iso: string, hoy = fechaEnGuayaquil(new Date())): string {
  const dias = Math.round((diaUtc(hoy) - diaUtc(fechaEnGuayaquil(new Date(iso)))) / MS_POR_DIA);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 30) return `hace ${dias} días`;
  if (dias < 365) {
    const meses = Math.floor(dias / 30);
    return `hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  }
  const anios = Math.floor(dias / 365);
  return `hace ${anios} ${anios === 1 ? 'año' : 'años'}`;
}
