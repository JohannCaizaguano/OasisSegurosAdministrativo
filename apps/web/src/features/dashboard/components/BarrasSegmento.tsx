import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { porcentaje } from '../panel';

export interface Segmento {
  id: string;
  nombre: ReactNode;
  polizas: number;
  primaVigente: string;
  pendiente: string;
  /** Si existe, la fila entera lleva a esa lista. */
  enlace?: string;
}

function centavos(monto: string): number {
  return Math.round(Number(monto) * 100);
}

const FILA =
  'group fila-interactiva -mx-2 grid min-h-control grid-cols-[minmax(0,1fr)] gap-1.5 rounded-md px-2 py-2 transition-[background-color,transform] duration-150';

/**
 * Barras horizontales de prima vigente; el tramo claro interior es lo que aún falta cobrar. Al
 * pasar el cursor la fila toma el hueso y su barra se engrosa.
 */
export function BarrasSegmento({
  segmentos,
  className,
  retardoMs = 0,
}: {
  segmentos: Segmento[];
  className?: string;
  /** Las barras crecen cuando su tarjeta ya llegó. */
  retardoMs?: number;
}) {
  const tope = Math.max(1, ...segmentos.map((s) => centavos(s.primaVigente)));

  return (
    <ul className={cn('grid grid-cols-[minmax(0,1fr)] content-start gap-1', className)}>
      {segmentos.map((segmento, indice) => {
        const prima = centavos(segmento.primaVigente);
        const pendiente = Math.min(prima, centavos(segmento.pendiente));
        const cobrado = prima - pendiente;
        const cuerpo = (
          <>
            <span className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate font-semibold transition-colors duration-150 group-hover:text-link">
                {segmento.nombre}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <span className="cifra font-semibold">
                  {formatearMoneda(segmento.primaVigente)}
                </span>
                {segmento.enlace && (
                  <ChevronRight
                    aria-hidden="true"
                    className="-mr-1 size-4 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                  />
                )}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="flex h-2 overflow-hidden rounded-full bg-secondary transition-transform duration-150 group-hover:scale-y-150"
            >
              <span
                className="flex origin-left animate-crecer-x overflow-hidden rounded-full"
                style={{
                  width: `${(prima / tope) * 100}%`,
                  animationDelay: `${retardoMs + Math.min(indice, 6) * 30}ms`,
                  animationDuration: '450ms',
                }}
              >
                <span className="bg-primary" style={{ flexGrow: cobrado }} />
                <span
                  className="bg-input transition-colors duration-150 group-hover:bg-muted-foreground"
                  style={{ flexGrow: pendiente }}
                />
              </span>
            </span>
            <span className="text-caption text-muted-foreground">
              {segmento.polizas} {segmento.polizas === 1 ? 'póliza' : 'pólizas'} · Cobrado{' '}
              <span className="cifra">
                {porcentaje((cobrado / 100).toFixed(2), segmento.primaVigente)} %
              </span>{' '}
              · Pendiente <span className="cifra">{formatearMoneda(segmento.pendiente)}</span>
            </span>
          </>
        );
        return (
          <li key={segmento.id}>
            {segmento.enlace ? (
              <Link viewTransition to={segmento.enlace} className={cn(FILA, 'active:scale-[.99]')}>
                {cuerpo}
              </Link>
            ) : (
              <div className={FILA}>{cuerpo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
