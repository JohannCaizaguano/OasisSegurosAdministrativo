import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  titulo: string;
  descripcion?: ReactNode;
  /** Icono de la sección, en una casilla de 44 px de arena hundida (decorativo). */
  icono?: LucideIcon;
  /** Línea de contexto con datos reales («27 pólizas · 25 vigentes»). */
  meta?: ReactNode;
  /**
   * Acciones de la página, a la derecha; como máximo una con `variant="primary"`. En el teléfono
   * bajan a su propia línea y se reparten todo el ancho.
   */
  children?: ReactNode;
}

/** Cabecera de cada página: título, frase de contexto y acciones (DESIGN.md §Layout). */
export function Encabezado({ titulo, descripcion, icono: Icono, meta, children }: Props) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 animate-panel items-start gap-3.5">
        {Icono ? (
          <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
            <Icono aria-hidden="true" className="size-[22px]" />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-headline-movil font-bold riel:text-headline">{titulo}</h1>
          {descripcion ? <p className="max-w-[65ch] text-muted-foreground">{descripcion}</p> : null}
          {meta ? (
            <p className="cifra text-label font-semibold text-muted-foreground">{meta}</p>
          ) : null}
        </div>
      </div>
      {children ? (
        <div className="flex flex-wrap items-center gap-2.5 max-riel:w-full max-riel:*:flex-1">
          {children}
        </div>
      ) : null}
    </header>
  );
}
