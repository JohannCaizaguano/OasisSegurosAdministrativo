import { fechaEnGuayaquil } from '@oasis/shared';

export type TonoPlazo = 'error' | 'aviso' | 'neutro';

const FECHA_ISO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guayaquil',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const MS_POR_DIA = 86_400_000;

/** Día civil de Guayaquil de un instante ISO, como `aaaa-mm-dd`. */
function fechaIso(fecha: string): string {
  return fecha.includes('T') ? FECHA_ISO.format(new Date(fecha)) : fecha;
}

export function diasHastaSolicitud(venceEn: string, hoy = fechaEnGuayaquil(new Date())): number {
  const [anio, mes, dia] = fechaIso(venceEn).split('-').map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoy.split('-').map(Number);
  return Math.round(
    (Date.UTC(anio, mes - 1, dia) - Date.UTC(anioHoy, mesHoy - 1, diaHoy)) / MS_POR_DIA,
  );
}

/** D12: el plazo se avisa desde dos días antes; una solicitud vencida es el error. */
export function describirPlazo(
  venceEn: string,
  hoy = fechaEnGuayaquil(new Date()),
): { texto: string; tono: TonoPlazo } {
  const dias = diasHastaSolicitud(venceEn, hoy);
  if (dias < 0) {
    const atraso = Math.abs(dias);
    return {
      texto: `Venció hace ${atraso} ${atraso === 1 ? 'día' : 'días'}`,
      tono: 'error',
    };
  }
  if (dias === 0) {
    return { texto: 'Vence hoy', tono: 'aviso' };
  }
  if (dias <= 2) {
    return { texto: `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`, tono: 'aviso' };
  }
  return { texto: `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`, tono: 'neutro' };
}
