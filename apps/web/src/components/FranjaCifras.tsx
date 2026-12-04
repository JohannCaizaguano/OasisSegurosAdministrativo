import { Check, type LucideIcon } from 'lucide-react';
import { useId, type CSSProperties, type ReactNode } from 'react';

import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

export interface CifraFiltro {
  /** Se compara con el filtro activo. */
  clave: string;
  /** «Vigentes», «En mora»… */
  etiqueta: string;
  valor: number;
  /** La cifra que pide acción (una por vista): sin seleccionar, su icono va en la noche. */
  atencion?: boolean;
  /** Icono de la cifra, en una casilla de 36 px (decorativo). */
  icono?: LucideIcon;
  /** Línea de contexto bajo la cifra («$12.400,00 en primas», «75 % de la cartera»). */
  detalle?: ReactNode;
  /** Parte del total entre 0 y 1: dibuja una barra fina bajo la cifra. Acompáñela de `detalle`. */
  proporcion?: number;
}

interface Props {
  cifras: CifraFiltro[];
  activa: string | null;
  alCambiar: (clave: string | null) => void;
  /** Nombre del grupo de filtros para lectores de pantalla («Vista de la cartera»). */
  nombre?: string;
  /**
   * Total de referencia: cada cifra sin `detalle` ni `proporcion` muestra «N % del total» y su
   * barra, para que todas las franjas tengan la misma altura y lectura.
   */
  total?: number;
}

function porcentaje(valor: number, total: number): string {
  return `${Math.round((valor / total) * 100)} % del total`;
}

/** La cifra cuenta hasta su valor; el nombre accesible del botón lleva siempre el valor final. */
function Cifra({ valor, noche }: { valor: number; noche: boolean }) {
  const mostrado = useCifraAnimada(valor) ?? valor;

  return (
    <span
      className={cn(
        'cifra text-2xl leading-none font-bold riel:text-cifra',
        noche && 'text-sidebar-primary',
      )}
    >
      {Math.round(mostrado)}
    </span>
  );
}

function Tarjeta({
  cifra,
  posicion,
  esActiva,
  alCambiar,
  total,
}: {
  cifra: CifraFiltro;
  posicion: number;
  esActiva: boolean;
  alCambiar: Props['alCambiar'];
  total?: number;
}) {
  const { clave, etiqueta, valor, atencion = false, icono: Icono } = cifra;
  const conTotal = total !== undefined && total > 0;
  const detalle = cifra.detalle ?? (conTotal ? porcentaje(valor, total) : undefined);
  const proporcion = cifra.proporcion ?? (conTotal ? valor / total : undefined);
  // La noche sigue a la selección: la tarjeta activa es la única oscura de la franja.
  const noche = esActiva;
  const idDetalle = useId();
  const ancho = proporcion === undefined ? null : Math.min(Math.max(proporcion, 0), 1) * 100;

  return (
    <button
      type="button"
      aria-pressed={esActiva}
      aria-label={`${etiqueta} ${valor}`}
      aria-describedby={detalle ? idDetalle : undefined}
      data-noche={noche ? 'true' : undefined}
      data-atencion={atencion ? 'true' : undefined}
      onClick={() => alCambiar(esActiva ? null : clave)}
      style={{ '--i': posicion } as CSSProperties}
      className={cn(
        'group/cifra relative flex min-h-[84px] min-w-[168px] shrink-0 animate-panel cursor-pointer snap-start flex-col items-start gap-1.5 rounded-lg p-3.5 text-left transition-[background-color,color,transform] duration-200 select-none escalonado riel:min-h-[92px] riel:min-w-0 riel:p-[18px]',
        noche
          ? 'tarjeta-interactiva-noche bg-sidebar bg-[image:var(--night-glow)] text-sidebar-foreground shadow-noche'
          : 'tarjeta-interactiva bg-card shadow-sm',
      )}
    >
      <span className="flex items-center gap-2.5 pr-5">
        {Icono ? (
          <span
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-md transition-colors duration-150',
              noche
                ? 'bg-sidebar-accent text-sidebar-primary'
                : atencion
                  ? 'bg-sidebar text-sidebar-primary'
                  : 'bg-secondary text-foreground group-hover/cifra:bg-background',
            )}
          >
            <Icono aria-hidden="true" className="size-[18px]" />
          </span>
        ) : null}
        <span
          className={cn(
            'text-label font-semibold',
            noche ? 'text-sidebar-muted' : 'text-muted-foreground',
          )}
        >
          {etiqueta}
        </span>
      </span>
      <Cifra valor={valor} noche={noche} />
      {detalle ? (
        <span
          id={idDetalle}
          className={cn(
            'cifra text-caption',
            noche ? 'text-sidebar-muted' : 'text-muted-foreground',
          )}
        >
          {detalle}
        </span>
      ) : null}
      {ancho !== null ? (
        <span
          aria-hidden="true"
          data-proporcion
          className={cn(
            'mt-auto block h-1 w-full overflow-hidden rounded-full',
            noche ? 'bg-sidebar-accent' : 'bg-secondary',
          )}
        >
          <span
            className={cn(
              'block h-full origin-left animate-crecer-x rounded-full',
              noche ? 'bg-sidebar-primary' : 'bg-foreground',
            )}
            style={{ width: `${ancho}%` }}
          />
        </span>
      ) : null}
      {esActiva ? (
        <Check
          aria-hidden="true"
          className={cn('absolute top-3 right-3 size-4 animate-menu', 'text-sidebar-primary')}
        />
      ) : null}
    </button>
  );
}

/**
 * Franja de cifras que filtran (DESIGN.md §Cifras que filtran): botones con `aria-pressed`; la
 * activa pasa a la noche con su cifra en oro y la marca de verificación, y la que pide acción
 * lleva su icono en una casilla de noche. Volver a pulsar la activa quita el filtro. Bajo
 * 760 px es una fila con desplazamiento y ajuste a cada tarjeta.
 */
export function FranjaCifras({ cifras, activa, alCambiar, nombre, total }: Props) {
  return (
    <div
      role="group"
      aria-label={nombre ?? 'Filtrar por cifra'}
      className="-mx-4 -my-1 flex snap-x snap-proximity gap-3 overflow-x-auto scroll-px-4 px-4 py-1 sin-barra riel:mx-0 riel:my-0 riel:grid riel:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] riel:gap-4 riel:overflow-visible riel:px-0 riel:py-0"
    >
      {cifras.map((cifra, posicion) => (
        <Tarjeta
          key={cifra.clave}
          cifra={cifra}
          posicion={posicion}
          esActiva={activa === cifra.clave}
          alCambiar={alCambiar}
          total={total}
        />
      ))}
    </div>
  );
}
