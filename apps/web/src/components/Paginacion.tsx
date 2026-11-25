import { cn } from '@/lib/utils';

export interface PaginacionProps {
  pagina: number;
  pageSize: number;
  total: number;
  cargando?: boolean;
  alCambiar: (pagina: number) => void;
}

const CLASE_BOTON =
  'inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-md bg-card px-3 text-label font-semibold whitespace-nowrap text-foreground shadow-sm transition-transform hover:bg-secondary active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 motion-reduce:active:scale-100';

const CLASE_ACTUAL = 'bg-primary text-primary-foreground shadow-none hover:bg-primary';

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
  if (total === 0) {
    return null;
  }

  const totalPaginas = Math.max(1, Math.ceil(total / pageSize));
  const paginaActual = Math.min(Math.max(1, pagina), totalPaginas);
  const paginas = paginasVisibles(paginaActual, totalPaginas);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-label text-muted-foreground">
      <p>
        Mostrando{' '}
        <strong className="cifra font-semibold text-foreground">
          {(paginaActual - 1) * pageSize + 1}–{Math.min(paginaActual * pageSize, total)}
        </strong>{' '}
        de <strong className="cifra font-semibold text-foreground">{total}</strong>
      </p>

      <nav aria-label="Paginación" className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label="Página anterior"
          disabled={paginaActual <= 1 || cargando}
          onClick={() => alCambiar(paginaActual - 1)}
          className={CLASE_BOTON}
        >
          Anterior
        </button>

        {paginas.map((numero, indice) =>
          numero === null ? (
            <span
              key={`separador-${indice}`}
              aria-hidden="true"
              className="grid min-w-6 place-items-center text-muted-foreground"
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
                  alCambiar(numero);
                }
              }}
              className={cn(CLASE_BOTON, numero === paginaActual && CLASE_ACTUAL)}
            >
              {numero}
            </button>
          ),
        )}

        <button
          type="button"
          aria-label="Página siguiente"
          disabled={paginaActual >= totalPaginas || cargando}
          onClick={() => alCambiar(paginaActual + 1)}
          className={CLASE_BOTON}
        >
          Siguiente
        </button>
      </nav>
    </div>
  );
}
