import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface ColumnaLista {
  clave: string;
  encabezado: ReactNode;
  /**
   * Oculta la columna por debajo de 760 px (`medio` y `escritorio`) o de 980 px (`angosta`).
   * `medio` nombra una columna secundaria y `escritorio`, un dato que solo cabe en el escritorio:
   * en el teléfono la fila conserva identidad, estado y acción.
   */
  oculta?: 'medio' | 'angosta' | 'escritorio';
  alineacion?: 'izquierda' | 'derecha';
  /** Orden de la columna, para un encabezado que ordena. */
  ariaSort?: 'ascending' | 'descending' | 'none';
}

export interface IdentidadFila {
  /** El dato principal; si es un enlace, lo pone quien llama. */
  titulo: ReactNode;
  /** Texto completo para el `title` cuando `titulo` es un nodo. */
  tituloTexto?: string;
  /** Segunda línea. */
  apoyo?: ReactNode;
  /** Texto completo para el `title` cuando `apoyo` es un nodo. */
  apoyoTexto?: string;
  avatar?: { texto: string; forma?: 'circulo' | 'cuadrado' };
}

export interface FilaLista {
  id: string;
  identidad: IdentidadFila;
  /** Una celda por columna, en el mismo orden que `columnas`. */
  celdas: ReactNode[];
}

interface Props {
  columnas: ColumnaLista[];
  filas: FilaLista[];
  etiqueta: string;
}

const CLASE_ENCABEZADO =
  'h-10 text-left align-middle text-tabla font-semibold tracking-[0.06em] text-muted-foreground uppercase';

/** Fila del teléfono: la identidad arriba y, debajo, el estado con la acción a la derecha. */
const CLASE_FILA =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-t border-border py-3 hover:bg-secondary/40 riel:table-row riel:h-16 riel:gap-0 riel:py-0';

/** La identidad se queda con el ancho sobrante; las columnas no se estiran (`w-px`). */
const CLASE_CELDA = 'min-w-0 p-0 align-middle riel:w-px riel:px-3 riel:py-2';

function claseOculta(oculta?: ColumnaLista['oculta']): string {
  // `medio` y `escritorio` comparten el corte de 760 px: uno describe densidad y el otro un dato
  // que no cabe en el teléfono (ponytail: se separan si el escritorio cambia de corte).
  if (oculta === 'medio' || oculta === 'escritorio') {
    return 'hidden riel:table-cell';
  }
  if (oculta === 'angosta') {
    return 'hidden min-[980px]:table-cell';
  }
  return '';
}

function textoDe(nodo: ReactNode): string | undefined {
  return typeof nodo === 'string' || typeof nodo === 'number' ? String(nodo) : undefined;
}

/** Lista del personal (DESIGN.md §Lista de datos): fila con identidad y columnas que se ocultan. */
export function ListaDatos({ columnas, filas, etiqueta }: Props) {
  if (filas.length === 0) {
    return null;
  }

  return (
    // A 360 px la fila es una tarjeta de dos líneas y nada se superpone; desde 760 px la tabla
    // reparte el ancho y el `overflow-x` solo cubre un escritorio demasiado angosto.
    <div className="min-w-0 riel:overflow-x-auto">
      <table className="block w-full text-cuerpo riel:table">
        <caption className="sr-only">{etiqueta}</caption>
        <thead className="hidden riel:table-header-group">
          <tr>
            <th scope="col" className={cn(CLASE_ENCABEZADO, 'pr-3')}>
              <span className="sr-only">Identidad</span>
            </th>
            {columnas.map((columna) => (
              <th
                key={columna.clave}
                scope="col"
                aria-sort={columna.ariaSort}
                className={cn(
                  CLASE_ENCABEZADO,
                  'px-3',
                  columna.alineacion === 'derecha' && 'text-right',
                  claseOculta(columna.oculta),
                )}
              >
                {columna.encabezado}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block riel:table-row-group">
          {filas.map((fila) => (
            <tr key={fila.id} className={CLASE_FILA}>
              <td className="col-span-2 w-full min-w-0 p-0 align-middle riel:max-w-0 riel:py-2 riel:pr-3">
                <div className="flex min-w-0 items-center gap-3">
                  {fila.identidad.avatar ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-flex size-10 shrink-0 items-center justify-center bg-secondary text-label font-semibold text-foreground',
                        fila.identidad.avatar.forma === 'cuadrado' ? 'rounded-sm' : 'rounded-full',
                      )}
                    >
                      {fila.identidad.avatar.texto}
                    </span>
                  ) : null}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div
                      className="min-w-0 truncate text-label font-semibold"
                      title={fila.identidad.tituloTexto ?? textoDe(fila.identidad.titulo)}
                    >
                      {fila.identidad.titulo}
                    </div>
                    {fila.identidad.apoyo ? (
                      <div
                        className="min-w-0 truncate text-caption text-muted-foreground"
                        title={fila.identidad.apoyoTexto ?? textoDe(fila.identidad.apoyo)}
                      >
                        {fila.identidad.apoyo}
                      </div>
                    ) : null}
                  </div>
                </div>
              </td>

              {fila.celdas.map((celda, indice) => {
                const columna = columnas[indice];
                return (
                  <td
                    key={columna?.clave ?? indice}
                    className={cn(
                      CLASE_CELDA,
                      columna?.alineacion === 'derecha' && 'justify-self-end text-right',
                      claseOculta(columna?.oculta),
                    )}
                  >
                    {celda}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
