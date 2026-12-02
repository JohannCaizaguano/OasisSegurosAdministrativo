import type { CSSProperties, ReactNode } from 'react';
import { AlertTriangle, Inbox, RefreshCw, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Anchos que alternan entre filas para que el esqueleto no parezca un patrón repetido. */
const ANCHOS_TITULO = ['w-2/5', 'w-1/2', 'w-1/3'];
const ANCHOS_APOYO = ['w-3/5', 'w-2/5', 'w-1/2'];

/**
 * Estados de carga, error y vacío compartidos por las páginas de datos. El esqueleto copia la
 * fila de `ListaDatos`: tarjeta de dos líneas en el teléfono y fila de tabla desde 760 px.
 */
export function EsqueletoTabla({ filas = 3 }: { filas?: number }) {
  return (
    <div className="grid gap-2 riel:gap-0" aria-hidden="true">
      {Array.from({ length: filas }, (_, indice) => (
        <div
          key={indice}
          style={{ '--i': indice } as CSSProperties}
          className="grid animate-fila gap-3 rounded-lg bg-background p-3 escalonado riel:flex riel:h-16 riel:items-center riel:gap-6 riel:rounded-none riel:border-t riel:border-border riel:bg-transparent riel:p-0"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="grid min-w-0 flex-1 gap-2">
              <Skeleton className={cn('h-3.5', ANCHOS_TITULO[indice % 3])} />
              <Skeleton className={cn('h-3', ANCHOS_APOYO[indice % 3])} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-6 riel:contents">
            <Skeleton className="h-3.5 w-24 max-riel:w-20" />
            <Skeleton className="h-3.5 w-28 max-riel:hidden" />
            <Skeleton className="h-6 w-20 rounded-full" />
            <div className="flex gap-1.5 max-riel:hidden">
              <Skeleton className="h-10 w-16" />
              <Skeleton className="size-10" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Icono grande dentro de un círculo doble: la ilustración sobria de los estados vacíos y de error. */
function Medallon({ icono: Icono, error = false }: { icono: LucideIcon; error?: boolean }) {
  return (
    <span
      className={cn(
        'mb-1 grid size-20 place-items-center rounded-full',
        error ? 'bg-estado-error-fondo/60' : 'bg-secondary/55',
      )}
    >
      <span
        className={cn(
          'grid size-14 place-items-center rounded-full',
          error ? 'bg-estado-error-fondo text-estado-error' : 'bg-secondary text-muted-foreground',
        )}
      >
        <Icono className="size-6" aria-hidden="true" />
      </span>
    </span>
  );
}

export function AvisoError({ error, alReintentar }: { error: unknown; alReintentar?: () => void }) {
  const mensaje =
    error instanceof Error && error.message
      ? error.message
      : 'No fue posible cargar los datos. Verifique su conexión e intente de nuevo.';

  return (
    <div
      role="alert"
      className="flex animate-panel flex-col items-center gap-2 px-4 py-10 text-center"
    >
      <Medallon icono={AlertTriangle} error />
      <p className="text-title font-semibold">No se pudo cargar</p>
      <p className="max-w-prose text-muted-foreground">{mensaje}</p>
      {alReintentar ? (
        <Button type="button" variant="secondary" className="mt-1" onClick={alReintentar}>
          <RefreshCw aria-hidden="true" />
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}

interface AvisoVacioProps {
  children: string;
  descripcion?: string;
  accion?: ReactNode;
  /** Icono de la sección vacía; por omisión, la bandeja. */
  icono?: LucideIcon;
}

export function AvisoVacio({ children, descripcion, accion, icono = Inbox }: AvisoVacioProps) {
  return (
    <div className="flex animate-panel flex-col items-center gap-2 px-4 py-10 text-center">
      <Medallon icono={icono} />
      <p className="text-title font-semibold">{children}</p>
      {descripcion ? <p className="max-w-prose text-muted-foreground">{descripcion}</p> : null}
      {accion ? <div className="mt-1">{accion}</div> : null}
    </div>
  );
}
