import { SlidersHorizontal, X } from 'lucide-react';
import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';

const CONSULTA_TELEFONO = '(max-width: 759.98px)';

function suscribir(avisar: () => void): () => void {
  if (typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const lista = window.matchMedia(CONSULTA_TELEFONO);
  lista.addEventListener('change', avisar);
  return () => lista.removeEventListener('change', avisar);
}

/** Sin `matchMedia` (jsdom) cuenta como escritorio: los filtros se ven en línea. */
function esTelefono(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA_TELEFONO).matches;
}

export interface ChipFiltro {
  clave: string;
  /** Lo que filtra, en palabras: «Estado: Vigente», «Búsqueda: ana». */
  etiqueta: string;
  alQuitar: () => void;
}

interface Props {
  /** El conteo de la lista («27 pólizas»), con su `data-testid`. */
  conteo: ReactNode;
  /** El campo de búsqueda, si la lista lo tiene: en el teléfono queda siempre visible. */
  buscador?: ReactNode;
  /** Cuántos filtros de `children` están activos (el número del botón «Filtros»). */
  activos: number;
  /** Hay algún filtro o búsqueda aplicados: muestra «Limpiar filtros». */
  hayFiltros: boolean;
  /** Total de resultados, para «Ver N resultados». */
  resultados?: number;
  alLimpiar: () => void;
  /**
   * Filtros aplicados como chips bajo la barra, cada uno con su «×». Con al menos uno, «Limpiar
   * todo» va al final de los chips y sustituye a «Limpiar filtros».
   */
  chips?: ChipFiltro[];
  /** Los campos de filtro, con su label: en línea en escritorio y en una hoja inferior en el teléfono. */
  children?: ReactNode;
}

/**
 * Barra de la lista (DESIGN.md §Lista de datos). Desde 760 px, el conteo arriba y los campos en una
 * rejilla de columnas iguales, la misma en todos los módulos; en el teléfono el buscador queda a la vista y el resto de filtros se pliega en «Filtros».
 * Los campos se montan una sola vez, en la línea o en la hoja, nunca en ambas.
 */
export function BarraFiltros({
  conteo,
  buscador,
  activos,
  hayFiltros,
  resultados,
  alLimpiar,
  chips = [],
  children,
}: Props) {
  const telefono = useSyncExternalStore(suscribir, esTelefono, () => false);
  const [abierta, setAbierta] = useState(false);

  const hayChips = chips.length > 0;
  const aplicados = hayChips ? <Chips chips={chips} alLimpiar={alLimpiar} /> : null;

  if (!telefono) {
    return (
      <div className="grid gap-3">
        <div className="flex min-h-9 items-center gap-3">
          <div className="mr-auto">{conteo}</div>
          {hayFiltros && !hayChips ? (
            <Button type="button" variant="link" size="sm" onClick={alLimpiar}>
              Limpiar filtros
            </Button>
          ) : null}
        </div>
        {buscador || children ? (
          // Columnas de igual ancho en todos los módulos: cada campo ocupa una (el buscador, dos),
          // sin importar el ancho que traiga, y la fila se alinea a la izquierda.
          <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] items-end gap-3 *:w-auto!">
            {buscador ? <div className="col-span-2">{buscador}</div> : null}
            {children}
          </div>
        ) : null}
        {aplicados}
      </div>
    );
  }

  const boton = children ? (
    <Button
      type="button"
      variant="secondary"
      className="shrink-0"
      aria-label={activos > 0 ? `Filtros, ${activos} activos` : 'Filtros'}
      onClick={() => setAbierta(true)}
    >
      <SlidersHorizontal aria-hidden="true" />
      Filtros
      {activos > 0 ? (
        <span
          aria-hidden="true"
          className="cifra grid size-5 place-items-center rounded-full bg-primary text-mini text-primary-foreground"
        >
          {activos}
        </span>
      ) : null}
    </Button>
  ) : null;

  return (
    <div className="grid gap-3">
      <div className="flex min-h-control items-center gap-2">
        <div className="mr-auto">{conteo}</div>
        {buscador ? null : boton}
      </div>
      {buscador ? (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{buscador}</div>
          {boton}
        </div>
      ) : null}
      {aplicados}

      {children ? (
        <Sheet open={abierta} onOpenChange={setAbierta}>
          <SheetContent lado="abajo" aria-describedby={undefined}>
            <SheetTitle className="text-title font-bold">Filtros</SheetTitle>
            <div className="grid gap-4">{children}</div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button type="button" variant="quiet" disabled={!hayFiltros} onClick={alLimpiar}>
                Limpiar
              </Button>
              <Button type="button" onClick={() => setAbierta(false)}>
                {resultados === undefined
                  ? 'Ver resultados'
                  : `Ver ${resultados} ${resultados === 1 ? 'resultado' : 'resultados'}`}
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}

/** Chips de los filtros aplicados: entran escalonados y cada «×» amplía su objetivo a 44 px. */
function Chips({ chips, alLimpiar }: { chips: ChipFiltro[]; alLimpiar: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul aria-label="Filtros aplicados" className="m-0 flex list-none flex-wrap gap-2 p-0">
        {chips.map((chip, posicion) => (
          <li
            key={chip.clave}
            style={{ '--i': posicion } as CSSProperties}
            className="inline-flex h-9 max-w-full animate-menu items-center gap-1 rounded-full bg-secondary py-1 pr-1 pl-3.5 text-label font-semibold escalonado"
          >
            <span className="truncate">{chip.etiqueta}</span>
            <button
              type="button"
              aria-label={`Quitar filtro ${chip.etiqueta}`}
              onClick={chip.alQuitar}
              className="relative grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-[background-color,color,scale] duration-150 after:absolute after:-inset-2 hover:bg-card hover:text-foreground active:scale-90"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="link" size="sm" onClick={alLimpiar}>
        Limpiar todo
      </Button>
    </div>
  );
}
