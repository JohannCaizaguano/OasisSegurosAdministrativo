import { fechaEnGuayaquil } from '@oasis/shared';
import { Clock, TriangleAlert, type LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

const MILISEGUNDOS_POR_DIA = 86_400_000;

/** Días entre dos fechas civiles `aaaa-mm-dd`, sin pasar por la zona horaria del navegador. */
function diasHasta(fecha: string, hoy: string): number {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoy.split('-').map(Number);
  return Math.round(
    (Date.UTC(anio, mes - 1, dia) - Date.UTC(anioHoy, mesHoy - 1, diaHoy)) / MILISEGUNDOS_POR_DIA,
  );
}

function describirPlazo(dias: number): { texto: string; clase: string; Icono: LucideIcon } {
  if (dias < 0) {
    const atraso = Math.abs(dias);
    return {
      texto: `Venció hace ${atraso} ${atraso === 1 ? 'día' : 'días'}`,
      clase: 'font-semibold text-estado-error',
      Icono: TriangleAlert,
    };
  }
  if (dias === 0) {
    return { texto: 'Vence hoy', clase: 'font-semibold text-estado-aviso', Icono: Clock };
  }
  if (dias <= 30) {
    return {
      texto: `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`,
      clase: 'font-semibold text-estado-aviso',
      Icono: Clock,
    };
  }
  const meses = Math.ceil(dias / 30);
  return {
    texto: `Vence en ${meses} ${meses === 1 ? 'mes' : 'meses'}`,
    clase: 'text-muted-foreground',
    Icono: Clock,
  };
}

/** Plazo en texto (DESIGN.md §Lista de datos): el texto es el dato; el icono solo lo refuerza. */
export function Plazo({ fecha, className }: { fecha: string; className?: string }) {
  const { texto, clase, Icono } = describirPlazo(diasHasta(fecha, fechaEnGuayaquil(new Date())));

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-caption whitespace-nowrap',
        clase,
        className,
      )}
    >
      <Icono aria-hidden="true" className="size-[13px] shrink-0" />
      {texto}
    </span>
  );
}
