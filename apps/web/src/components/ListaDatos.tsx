import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useId, useState, type MouseEvent, type ReactNode, type TransitionEvent } from 'react';

import { cn, tieneSeleccionTexto } from '@/lib/utils';

export interface ColumnaLista {
  /**
   * Con `'acciones'` la celda es la de acciones: en escritorio queda atenuada y se aviva al pasar
   * el cursor por la fila o al enfocar algo dentro, sin ocultarse nunca (el teclado y el toque la
   * necesitan).
   */
  clave: string;
  encabezado: ReactNode;
  /**
   * Oculta la columna por debajo de 760 px (`medio` y `escritorio`) o de 980 px (`angosta`).
   * `medio` nombra una columna secundaria y `escritorio`, un dato que solo cabe en el escritorio:
   * en el teléfono la fila conserva identidad, estado y acción.
   */
  oculta?: 'medio' | 'angosta' | 'escritorio';
  /** `centro` para cifras cortas (el número de cuota), que a la izquierda quedan sueltas. */
  alineacion?: 'izquierda' | 'derecha' | 'centro';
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
  /**
   * Casilla de 40 px al inicio de la fila: iniciales (personas en círculo, sociedades en cuadrado)
   * o el icono del documento (pagos, recibos), para que todas las listas alineen su identidad.
   */
  avatar?: { texto: string; forma?: 'circulo' | 'cuadrado' } | { icono: LucideIcon };
}

export interface FilaLista {
  id: string;
  identidad: IdentidadFila;
  /** Dato que pierde su columna en el teléfono (monto, fecha, plazo): va abajo a la izquierda. */
  resumen?: ReactNode;
  /** Una celda por columna, en el mismo orden que `columnas`. */
  celdas: ReactNode[];
  /**
   * Panel que se despliega bajo la fila. La identidad pasa a ser el botón que lo abre (con
   * `aria-expanded`), así que su `titulo` no debe ser un enlace; un clic en la fila fuera de un
   * control también lo abre.
   */
  detalle?: ReactNode;
  /**
   * Lo que hace un clic en la fila fuera de sus controles (p. ej. abrir el detalle del pago). Sin
   * él, la fila abre el enlace de su identidad.
   */
  alPulsar?: () => void;
}

interface Props {
  columnas: ColumnaLista[];
  filas: FilaLista[];
  etiqueta: string;
}

const CLASE_ENCABEZADO =
  'h-10 text-left align-middle text-tabla font-semibold tracking-[0.06em] text-muted-foreground uppercase';

/**
 * Fila del teléfono: tarjeta con la identidad arriba y, debajo, el resumen a la izquierda y el
 * estado con la acción a la derecha. Desde 760 px es una fila de tabla: al pasar el cursor toma el
 * hueso, el dato principal pasa a café subrayado, el avatar toma su anillo y asoma el chevron.
 */
const CLASE_FILA =
  'group grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-2.5 rounded-lg bg-background p-3 transition-colors duration-150 active:bg-secondary riel:table-row riel:h-16 riel:rounded-none riel:border-t riel:border-border riel:bg-transparent riel:p-0 riel:hover:bg-background riel:active:bg-secondary';

/** La identidad se queda con el ancho sobrante; las columnas no se estiran (`w-px`). */
const CLASE_CELDA = 'min-w-0 p-0 align-middle text-label riel:w-px riel:px-3 riel:py-2';

/**
 * Acciones neutras atenuadas en escritorio (70 %: con 55 % el texto baja de 4,5:1) y plenas al
 * usarlas. La atenuación va al control y no al contenedor: la opacidad del padre también apagaría
 * el rojo de «Rechazar», que necesita 4,5:1 y no se puede compensar desde el hijo.
 */
const CLASE_ACCIONES =
  'riel:[&_:is(button,a):not(.text-destructive)]:opacity-70 riel:[&_:is(button,a):not(.text-destructive)]:transition-[opacity,transform] riel:group-hover:[&_:is(button,a):not(.text-destructive)]:opacity-100 riel:group-focus-within:[&_:is(button,a):not(.text-destructive)]:opacity-100 riel:has-[[aria-expanded=true]]:[&_:is(button,a):not(.text-destructive)]:opacity-100';

/** Escalonado de 30 ms con tope de 8 filas; las filas que siguen montadas no repiten la entrada. */
const TOPE_ESCALONADO = 8;

/** Lo que ya responde al clic por sí mismo: la fila no lo intercepta. */
const SELECTOR_CONTROL = 'a, button, input, select, textarea, label, [role="menuitem"]';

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

function Avatar({ avatar }: { avatar: NonNullable<IdentidadFila['avatar']> }) {
  const esIcono = 'icono' in avatar;
  const Icono = esIcono ? avatar.icono : null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center bg-secondary text-label font-semibold text-foreground ring-muted-foreground/45 transition-[box-shadow,background-color] duration-150 riel:group-hover:bg-background riel:group-hover:ring-2',
        esIcono || avatar.forma === 'cuadrado' ? 'rounded-sm' : 'rounded-full',
      )}
    >
      {Icono ? <Icono className="size-[18px]" /> : esIcono ? null : avatar.texto}
    </span>
  );
}

function Identidad({ identidad, desplegable }: { identidad: IdentidadFila; desplegable: boolean }) {
  return (
    <>
      {identidad.avatar ? <Avatar avatar={identidad.avatar} /> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className="block min-w-0 truncate text-label font-semibold decoration-1 underline-offset-3 transition-colors duration-150 riel:group-hover:text-link riel:group-hover:underline"
          title={identidad.tituloTexto ?? textoDe(identidad.titulo)}
        >
          {identidad.titulo}
        </span>
        {identidad.apoyo ? (
          <span
            className="block min-w-0 truncate text-caption text-muted-foreground"
            title={identidad.apoyoTexto ?? textoDe(identidad.apoyo)}
          >
            {identidad.apoyo}
          </span>
        ) : null}
      </span>
      {desplegable ? (
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[abierta=true]:rotate-180 riel:hidden"
        />
      ) : null}
    </>
  );
}

function Fila({
  fila,
  columnas,
  posicion,
}: {
  fila: FilaLista;
  columnas: ColumnaLista[];
  posicion: number;
}) {
  const idDetalle = useId();
  const [abierta, setAbierta] = useState(false);
  // El panel sigue montado mientras se pliega; se desmonta al terminar la transición.
  const [montado, setMontado] = useState(false);
  const desplegable = fila.detalle !== undefined;

  function alternar() {
    if (abierta) {
      setAbierta(false);
      return;
    }
    setMontado(true);
    setAbierta(true);
  }

  function alPulsarFila(evento: MouseEvent<HTMLTableRowElement>) {
    const objetivo = evento.target;
    // Los clics de un menú en portal también suben por React: solo cuentan los de la propia fila.
    if (
      !(objetivo instanceof Element) ||
      !evento.currentTarget.contains(objetivo) ||
      objetivo.closest(SELECTOR_CONTROL) ||
      // Quien selecciona texto no quiere navegar.
      (window.getSelection()?.toString() ?? '') !== ''
    ) {
      return;
    }
    if (desplegable) {
      alternar();
      return;
    }
    if (fila.alPulsar) {
      fila.alPulsar();
      return;
    }
    // Sin panel, la fila entera abre el enlace de su identidad (el mismo destino del chevron).
    evento.currentTarget.querySelector<HTMLAnchorElement>('td:first-child a[href]')?.click();
  }

  function alTerminarTransicion(evento: TransitionEvent<HTMLDivElement>) {
    if (evento.target === evento.currentTarget && !abierta) {
      setMontado(false);
    }
  }

  const clasesIdentidad = 'flex min-w-0 items-center gap-3';

  return (
    <>
      <tr
        data-abierta={desplegable ? abierta : undefined}
        onClick={alPulsarFila}
        className={cn(
          CLASE_FILA,
          'animate-fila has-[>td:first-child_a[href]]:cursor-pointer',
          (desplegable || fila.alPulsar) && 'cursor-pointer',
          desplegable &&
            'data-[abierta=true]:rounded-b-none riel:data-[abierta=true]:bg-background',
        )}
        style={{ animationDelay: `${Math.min(posicion, TOPE_ESCALONADO - 1) * 30}ms` }}
      >
        <td className="col-span-3 w-full min-w-0 p-0 align-middle riel:max-w-0 riel:py-2 riel:pr-3 riel:pl-2.5">
          {desplegable ? (
            <button
              type="button"
              aria-expanded={abierta}
              aria-controls={idDetalle}
              onClick={(evento) => {
                if (!tieneSeleccionTexto(evento.currentTarget)) {
                  alternar();
                }
              }}
              className={cn(clasesIdentidad, 'w-full rounded-md text-left select-text')}
            >
              <Identidad identidad={fila.identidad} desplegable />
            </button>
          ) : (
            <div className={clasesIdentidad}>
              <Identidad identidad={fila.identidad} desplegable={false} />
            </div>
          )}
        </td>

        <td className="min-w-0 p-0 text-caption text-muted-foreground riel:hidden">
          {fila.resumen}
        </td>

        {fila.celdas.map((celda, indice) => {
          const columna = columnas[indice];
          return (
            <td
              key={columna?.clave ?? indice}
              className={cn(
                CLASE_CELDA,
                columna?.alineacion === 'derecha' && 'justify-self-end text-right',
                columna?.alineacion === 'centro' && 'riel:text-center',
                claseOculta(columna?.oculta),
              )}
            >
              {columna?.clave === 'acciones' ? (
                <div className={CLASE_ACCIONES}>{celda}</div>
              ) : (
                celda
              )}
            </td>
          );
        })}

        <td aria-hidden="true" className="hidden w-px p-0 pr-2.5 align-middle riel:table-cell">
          {/* Solo la fila que se despliega lleva chevron: las demás ya tienen su acción visible. */}
          {desplegable ? (
            <ChevronDown className="size-4 text-muted-foreground transition-transform duration-200 group-data-[abierta=true]:rotate-180" />
          ) : null}
        </td>
      </tr>

      {montado ? (
        <tr className="-mt-2 block rounded-b-lg bg-background riel:mt-0 riel:table-row">
          <td colSpan={columnas.length + 2} className="block p-0 riel:table-cell">
            <div
              id={idDetalle}
              onTransitionEnd={alTerminarTransicion}
              className={cn(
                'grid transition-[grid-template-rows,opacity] duration-250 ease-cajon starting:grid-rows-[0fr] starting:opacity-0',
                abierta ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="px-3 pt-1 pb-4 riel:pr-4 riel:pb-5 riel:pl-[52px]">
                  {fila.detalle}
                </div>
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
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
            <th scope="col" className={cn(CLASE_ENCABEZADO, 'pr-3 pl-2.5')}>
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
                  columna.alineacion === 'centro' && 'text-center',
                  claseOculta(columna.oculta),
                )}
              >
                {columna.encabezado}
              </th>
            ))}
            <td aria-hidden="true" className="w-px p-0" />
          </tr>
        </thead>
        <tbody className="grid gap-2 riel:table-row-group">
          {filas.map((fila, posicion) => (
            <Fila key={fila.id} fila={fila} columnas={columnas} posicion={posicion} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
