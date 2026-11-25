import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface CifraFiltro {
  /** Se compara con el filtro activo. */
  clave: string;
  /** «Vigentes», «En mora»… */
  etiqueta: string;
  valor: number;
  /** La cifra que pide acción: tarjeta de noche. Una sola por vista. */
  noche?: boolean;
}

interface Props {
  cifras: CifraFiltro[];
  activa: string | null;
  alCambiar: (clave: string | null) => void;
}

/**
 * Franja de cifras que filtran (DESIGN.md §Cifras que filtran): botones con `aria-pressed`, aro en
 * la activa, marca de verificación y la de noche para lo que pide acción. Volver a pulsar la
 * activa quita el filtro.
 */
export function FranjaCifras({ cifras, activa, alCambiar }: Props) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
      {cifras.map(({ clave, etiqueta, valor, noche = false }) => {
        const esActiva = activa === clave;

        return (
          <button
            key={clave}
            type="button"
            aria-pressed={esActiva}
            data-noche={noche ? 'true' : undefined}
            onClick={() => alCambiar(esActiva ? null : clave)}
            className={cn(
              'relative flex min-h-[92px] flex-col items-start gap-1 rounded-lg p-[18px] text-left transition-transform hover:-translate-y-0.5 active:scale-[.98] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100',
              noche
                ? 'bg-sidebar bg-[image:var(--night-glow)] text-sidebar-foreground shadow-noche'
                : 'bg-card shadow-sm',
              esActiva && (noche ? 'ring-2 ring-sidebar-primary' : 'ring-2 ring-primary'),
            )}
          >
            <span
              className={cn(
                'text-label font-semibold',
                noche ? 'text-sidebar-muted' : 'text-muted-foreground',
              )}
            >
              {etiqueta}
            </span>{' '}
            <span className={cn('cifra text-cifra font-bold', noche && 'text-sidebar-primary')}>
              {valor}
            </span>
            {esActiva ? (
              <Check
                aria-hidden="true"
                className={cn(
                  'absolute top-3.5 right-3.5 size-4',
                  noche ? 'text-sidebar-primary' : 'text-primary',
                )}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
