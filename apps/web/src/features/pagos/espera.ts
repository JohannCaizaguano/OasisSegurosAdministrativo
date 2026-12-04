import { fechaEnGuayaquil } from '@oasis/shared';

const MILISEGUNDOS_POR_DIA = 86_400_000;
/** Un pago que lleva más de tres días por validar se marca en la lista (Principio 1). */
const DIAS_TOLERABLES = 3;

function diaUtc(fecha: string): number {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return Date.UTC(anio, mes - 1, dia);
}

/** Días civiles de Guayaquil desde que se registró el pago, en texto y con su alerta. */
export function esperaDesde(
  registradoEn: string,
  ahora: Date,
): { dias: number; texto: string; demorado: boolean } {
  const dias = Math.max(
    0,
    Math.round(
      (diaUtc(fechaEnGuayaquil(ahora)) - diaUtc(fechaEnGuayaquil(new Date(registradoEn)))) /
        MILISEGUNDOS_POR_DIA,
    ),
  );
  const texto =
    dias === 0 ? 'Registrado hoy' : dias === 1 ? 'Registrado ayer' : `Registrado hace ${dias} días`;
  return { dias, texto, demorado: dias > DIAS_TOLERABLES };
}
