import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';

import { cn } from '@/lib/utils';

export interface PaginacionProps {
  pagina: number;
  pageSize: number;
  total: number;
  cargando?: boolean;
  alCambiar: (pagina: number) => void;
}

const CLASE_BOTON =
  'inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-md bg-card px-3 text-label font-semibold whitespace-nowrap text-foreground shadow-sm transition-[background-color,color,box-shadow,scale] duration-150 hover:bg-background hover:shadow-elevada active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-card disabled:hover:shadow-sm disabled:active:scale-100 motion-reduce:active:scale-100 max-riel:min-h-control max-riel:min-w-control';

/** Números y separadores solo desde 760 px; en el teléfono manda «Página n de N». */
const CLASE_NUMERO = 'max-riel:hidden';

const CLASE_ACTUAL =
  'bg-primary text-primary-foreground shadow-none hover:bg-primary-hover hover:shadow-none';

/** Páginas a pintar: con más de siete, primera, última y la actual con sus vecinas. */
function paginasVisibles(pagina: number, totalPaginas: number): (number | null)[] {
  if (totalPaginas <= 7) {
    return Array.from({ length: totalPaginas }, (_, indice) => indice + 1);
  }

  const candidatas = [...new Set([1, totalPaginas, pagina - 1, pagina, pagina + 1])]
    .filter((numero) => numero >= 1 && numero <= totalPaginas)
    .sort((a, b) => a - b);

  return candidatas.flatMap((numero, indice) =>
    indice > 0 && numero - candidatas[indice - 1] > 1 ? [null, numero] : [numero],
  );
}

/** Navegación de la lista (DESIGN.md §Paginación): «Mostrando a–b de n», números y extremos. */
export function Paginacion({
  pagina,
  pageSize,
  total,
  cargando = false,
  alCambiar,
}: PaginacionProps) {
  const raiz = useRef<HTMLDivElement>(null);

  if (total === 0) {
    return null;
  }

  const totalPaginas = Math.max(1, Math.ceil(total / pageSize));
  const paginaActual = Math.min(Math.max(1, pagina), totalPaginas);
  const paginas = paginasVisibles(paginaActual, totalPaginas);

  // La lista es el elemento anterior: al cambiar de página se vuelve a su inicio.
  function cambiar(destino: number) {
    alCambiar(destino);
    const lista = raiz.current?.previousElementSibling;
    if (lista instanceof HTMLElement && typeof lista.scrollIntoView === 'function') {
      lista.style.scrollMarginTop = '5rem';
      lista.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <div
      ref={raiz}
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-label text-muted-foreground max-riel:flex-col-reverse max-riel:text-caption"
    >
      <p>
        Mostrando{' '}
        <strong className="cifra font-semibold text-foreground">
          {(paginaActual - 1) * pageSize + 1}–{Math.min(paginaActual * pageSize, total)}
        </strong>{' '}
        de <strong className="cifra font-semibold text-foreground">{total}</strong>
      </p>

      <nav
        aria-label="Paginación"
        className="flex flex-wrap items-center gap-2 max-riel:w-full max-riel:flex-nowrap max-riel:justify-between"
      >
        <button
          type="button"
          aria-label="Página anterior"
          disabled={paginaActual <= 1 || cargando}
          onClick={() => cambiar(paginaActual - 1)}
          className={CLASE_BOTON}
        >
          <ChevronLeft aria-hidden="true" className="size-5 riel:size-4" />
          <span className="max-riel:hidden">Anterior</span>
        </button>

        <span className="cifra text-label font-semibold text-foreground riel:hidden">
          Página {paginaActual} de {totalPaginas}
        </span>

        {paginas.map((numero, indice) =>
          numero === null ? (
            <span
              key={`separador-${indice}`}
              aria-hidden="true"
              className={cn('grid min-w-6 place-items-center text-muted-foreground', CLASE_NUMERO)}
            >
              …
            </span>
          ) : (
            <button
              key={numero}
              type="button"
              aria-label={`Página ${numero}`}
              aria-current={numero === paginaActual ? 'page' : undefined}
              disabled={cargando}
              onClick={() => {
                if (numero !== paginaActual) {
                  cambiar(numero);
                }
              }}
              className={cn(CLASE_BOTON, CLASE_NUMERO, numero === paginaActual && CLASE_ACTUAL)}
            >
              {numero}
            </button>
          ),
        )}

        <button
          type="button"
          aria-label="Página siguiente"
          disabled={paginaActual >= totalPaginas || cargando}
          onClick={() => cambiar(paginaActual + 1)}
          className={CLASE_BOTON}
        >
          <span className="max-riel:hidden">Siguiente</span>
          <ChevronRight aria-hidden="true" className="size-5 riel:size-4" />
        </button>
      </nav>
    </div>
  );
}
