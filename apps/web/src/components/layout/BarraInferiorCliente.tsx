import { CircleUserRound, House, Receipt, ShieldCheck, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import { useIndicador } from './use-indicador';
import { useEsEscritorio } from './use-media';

interface Pestana {
  a: string;
  texto: string;
  icono: LucideIcon;
}

// ponytail: Pólizas y Recibos son anclas del PanelCliente hasta que HU-29 (S6) les dé página.
const PESTANAS: Pestana[] = [
  { a: '/', texto: 'Inicio', icono: House },
  { a: '/#polizas', texto: 'Pólizas', icono: ShieldCheck },
  { a: '/#pagos', texto: 'Recibos', icono: Receipt },
  { a: '/cuenta/contrasena', texto: 'Cuenta', icono: CircleUserRound },
];

const ANCLAS = new Set(PESTANAS.map(({ a }) => a));

/**
 * Pestañas del portal del cliente: barra inferior de papel en el teléfono y fila bajo la cabecera
 * desde 760 px (DESIGN.md §Navigation).
 */
export function BarraInferiorCliente() {
  const { pathname, hash } = useLocation();
  const conAncla = `${pathname}${hash}`;
  const actual = ANCLAS.has(conAncla) ? conAncla : pathname;
  const escritorio = useEsEscritorio();
  const { lista, registrar, estilo, visible } = useIndicador<HTMLDivElement>(
    PESTANAS.some(({ a }) => a === actual) ? actual : null,
  );

  return (
    <nav
      aria-label="Secciones del portal"
      data-barra="portal"
      className="fixed inset-x-0 bottom-0 z-30 [view-transition-name:barra-portal] bg-card pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--border)] riel:sticky riel:top-0 riel:bottom-auto riel:shadow-[inset_0_-1px_0_var(--border)]"
    >
      <div ref={lista} className="relative mx-auto max-w-5xl riel:px-[14px]">
        {/* Un solo activo que se desliza: píldora tras el icono en el teléfono, subrayado en escritorio. */}
        <span
          aria-hidden="true"
          hidden={!visible}
          style={estilo}
          className="pointer-events-none absolute top-0 left-0 rounded-full bg-secondary duration-300 ease-cajon motion-reduce:duration-0 riel:rounded-none riel:bg-transparent riel:shadow-[inset_0_-2px_0_var(--foreground)]"
        />
        <ul className="grid grid-cols-4 riel:flex riel:gap-1">
          {PESTANAS.map(({ a, texto, icono: Icono }) => {
            const activa = actual === a;
            return (
              <li key={a}>
                <Link
                  ref={escritorio ? registrar(a) : undefined}
                  viewTransition
                  to={a}
                  aria-current={activa ? 'page' : undefined}
                  className="group relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-mini text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current=page]:font-bold aria-[current=page]:text-foreground riel:min-h-control riel:flex-row riel:gap-2 riel:rounded-t-md riel:px-4 riel:text-label riel:hover:bg-secondary/50"
                >
                  <span
                    ref={escritorio ? undefined : registrar(a)}
                    className="relative grid h-8 w-14 place-items-center rounded-full transition-colors duration-150 group-hover:bg-secondary/60 group-aria-[current=page]:group-hover:bg-transparent riel:block riel:h-auto riel:w-auto riel:bg-transparent riel:group-hover:bg-transparent"
                  >
                    <Icono
                      aria-hidden="true"
                      className="relative size-[22px] transition-transform duration-[120ms] ease-out group-active:scale-[.94]"
                    />
                  </span>
                  {texto}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
