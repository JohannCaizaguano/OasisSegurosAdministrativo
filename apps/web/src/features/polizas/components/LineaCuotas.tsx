import type { EstadoCuota } from '@oasis/shared';
import type { CSSProperties, ReactNode } from 'react';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { CLASES_TONO, presentacionDe } from '@/components/estados';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

export interface PasoCuota {
  clave: string;
  numero: number;
  /** Monto decimal en texto; sin él, el paso muestra `contenido`. */
  valor?: string;
  fechaVencimiento?: string;
  estado?: EstadoCuota;
  /** Contenido propio del paso (los campos editables del plan). */
  contenido?: ReactNode;
}

/**
 * Plan de cuotas como línea de tiempo compacta: un punto numerado por cuota unido al siguiente,
 * con entrada escalonada. El número y la fecha van en texto; el tono del punto solo refuerza.
 */
export function LineaCuotas({ etiqueta, pasos }: { etiqueta: string; pasos: PasoCuota[] }) {
  return (
    <ol aria-label={etiqueta} className="m-0 grid list-none p-0">
      {pasos.map((paso, posicion) => {
        const tono = paso.estado ? presentacionDe('cuota', paso.estado).tono : null;
        const esUltimo = posicion === pasos.length - 1;
        return (
          <li
            key={paso.clave}
            style={{ '--i': posicion } as CSSProperties}
            className="relative grid animate-fila grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 escalonado"
          >
            {esUltimo ? null : (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute bottom-1 left-3 w-px -translate-x-1/2 bg-border',
                  paso.contenido ? 'top-10' : 'top-7',
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'cifra relative grid size-6 place-items-center rounded-full text-mini font-bold',
                paso.contenido ? 'mt-3' : 'mt-0.5',
                tono ? CLASES_TONO[tono] : 'bg-secondary text-foreground',
              )}
            >
              {paso.numero}
            </span>
            <div className="min-w-0 pb-3.5">
              {paso.contenido ?? (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-label">
                    <span className="sr-only">Cuota {paso.numero}: </span>
                    {paso.fechaVencimiento ? (
                      <span className="cifra text-muted-foreground">
                        Vence el {formatearFecha(paso.fechaVencimiento)}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-2">
                    {paso.estado ? <EstadoInsignia dominio="cuota" estado={paso.estado} /> : null}
                    {paso.valor ? (
                      <span className="cifra text-label font-semibold">
                        {formatearMoneda(paso.valor)}
                      </span>
                    ) : null}
                  </span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
