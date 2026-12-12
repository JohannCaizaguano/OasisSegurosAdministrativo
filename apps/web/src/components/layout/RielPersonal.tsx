import type { Rol } from '@oasis/shared';
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  Cog,
  FileText,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';

import isologo from '@/assets/isologo-oasis.webp';
import { usePagosPorValidar } from '@/features/pagos/hooks';
import { cn } from '@/lib/utils';

import { destinoActivo } from './estaActivo';
import { TarjetaUsuario } from './MenuUsuario';
import { useRielContraido } from './preferencia-riel';
import { useIndicador } from './use-indicador';
import { useRealce } from './use-realce';

interface Enlace {
  a: string;
  texto: string;
  /** Con el riel contraído la etiqueta va bajo el icono en 12 px: lo que sobra queda solo para lectores. */
  corto?: string;
  icono: LucideIcon;
}

interface Seccion {
  titulo: string;
  enlaces: Enlace[];
  soloAdmin?: boolean;
}

/** DESIGN.md §Navigation; «Reportes» entra en S8. Aseguradoras, Usuarios y Bitácora viven en Admin. */
const SECCIONES: Seccion[] = [
  {
    titulo: 'Operación',
    enlaces: [
      { a: '/', texto: 'Inicio', icono: LayoutDashboard },
      { a: '/clientes', texto: 'Clientes', icono: Users },
      { a: '/polizas', texto: 'Pólizas', icono: ShieldCheck },
      { a: '/pagos', texto: 'Pagos', icono: FileText },
      { a: '/cartera', texto: 'Cartera', icono: CalendarClock },
      { a: '/solicitudes-titular', texto: 'Solicitudes', icono: ClipboardList },
    ],
  },
  {
    titulo: 'Documentos',
    enlaces: [
      { a: '/recibos', texto: 'Recibos', icono: Receipt },
      { a: '/reportes', texto: 'Reportes', icono: BarChart3 },
    ],
  },
  {
    titulo: 'Administración',
    soloAdmin: true,
    // ponytail: la píldora de Admin. contaría recibos fallidos y saldo bajo; la SPA aún no tiene ese dato.
    enlaces: [{ a: '/admin', texto: 'Admin.', icono: Cog }],
  },
];

const ANCHO = { contraido: 92, expandido: 248 };
const CAJON = 'cubic-bezier(0.32, 0.72, 0, 1)';
const REALCE_PILDORA: Keyframe[] = [
  { transform: 'scale(1)' },
  { transform: 'scale(1.22)' },
  { transform: 'scale(1)' },
];

/**
 * Los iconos se mueven de su sitio viejo al nuevo al cambiar de ancho (FLIP): la fila cambia de
 * forma de una vez y nada salta. Sin animaciones del navegador o con movimiento reducido, cambia y ya.
 */
function useIconosQueViajan(contraido: boolean) {
  const nav = useRef<HTMLElement | null>(null);
  const antes = useRef<Map<string, DOMRect> | null>(null);

  function medir() {
    const iconos = nav.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? [];
    antes.current = new Map(
      Array.from(iconos, (icono) => [icono.dataset.flip ?? '', icono.getBoundingClientRect()]),
    );
  }

  useLayoutEffect(() => {
    const previas = antes.current;
    antes.current = null;
    if (!previas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    for (const icono of nav.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? []) {
      const previa = previas.get(icono.dataset.flip ?? '');
      if (!previa || typeof icono.animate !== 'function') {
        continue;
      }
      const ahora = icono.getBoundingClientRect();
      const dx = previa.left - ahora.left;
      const dy = previa.top - ahora.top;
      if (dx !== 0 || dy !== 0) {
        icono.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: 250,
          easing: CAJON,
        });
      }
    }
  }, [contraido]);

  const fijarNav = useCallback((nodo: HTMLElement | null) => {
    nav.current = nodo;
  }, []);

  return { nav: fijarNav, medir };
}

function Pildora({ cifra, contraido }: { cifra: number; contraido: boolean }) {
  const ref = useRealce<HTMLSpanElement>(cifra, REALCE_PILDORA, {
    duration: 260,
    easing: 'ease-out',
  });
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-testid="pildora-por-validar"
      className={cn(
        'cifra grid h-5 min-w-5 place-items-center rounded-full bg-sidebar-primary px-1.5 text-mini leading-none font-bold text-sidebar-primary-foreground',
        contraido ? 'absolute top-1 right-2' : 'ml-auto',
      )}
    >
      {cifra > 99 ? '99+' : cifra}
    </span>
  );
}

/**
 * Riel del personal en la noche del oasis (DESIGN.md §Navigation): expandido (248 px) con secciones,
 * etiquetas a la derecha y la tarjeta de la cuenta, o contraído (92 px) con la etiqueta bajo el
 * icono. Bajo 760 px se oculta: lo reemplaza la barra inferior.
 */
export function RielPersonal({ rol }: { rol: Rol }) {
  const { pathname } = useLocation();
  const { contraido, alternar } = useRielContraido();
  const { nav, medir } = useIconosQueViajan(contraido);
  const secciones = SECCIONES.filter((seccion) => !seccion.soloAdmin || rol === 'ADMIN');
  const porValidar = usePagosPorValidar(rol !== 'CLIENTE').data?.meta.total ?? 0;
  const activa =
    secciones.flatMap((seccion) => seccion.enlaces).find(({ a }) => destinoActivo(a, pathname))
      ?.a ?? null;
  const { lista, registrar, estilo, visible } = useIndicador<HTMLDivElement>(activa);
  const ancho = contraido ? ANCHO.contraido : ANCHO.expandido;
  // Las etiquetas nuevas montan con un fundido que espera a que el ancho termine de abrirse.
  const fundido = 'animate-[fade_180ms_ease_200ms_both]';
  let indice = 0;

  return (
    <nav
      ref={nav}
      aria-label="Navegación principal"
      data-superficie="noche"
      data-barra="riel"
      data-contraido={contraido}
      style={{ width: ancho }}
      className="sticky top-0 z-30 hidden h-dvh shrink-0 [view-transition-name:riel] overflow-hidden bg-sidebar text-sidebar-foreground transition-[width] duration-[250ms] ease-cajon riel:block"
    >
      {/* El contenido toma ya su ancho final: el riel lo descubre o lo recorta, sin reflujo del texto. */}
      <div style={{ width: ancho }} className="flex h-full flex-col">
        {contraido ? (
          <img
            src={isologo}
            alt="Oasis Seguros"
            width={52}
            height={52}
            draggable={false}
            className="mx-auto mt-[18px] mb-3 size-[52px] shrink-0 object-contain"
          />
        ) : (
          <div className="flex shrink-0 items-center gap-3 pt-5 pr-4 pb-4 pl-[26px]">
            <img
              src={isologo}
              alt="Oasis Seguros"
              width={40}
              height={40}
              draggable={false}
              className="size-10 shrink-0 object-contain"
            />
            <div className={cn('min-w-0', fundido)}>
              <p className="font-heading text-title leading-tight font-bold whitespace-nowrap">
                Oasis Seguros
              </p>
              <p className="text-caption leading-tight whitespace-nowrap text-sidebar-muted">
                Panel administrativo
              </p>
            </div>
          </div>
        )}

        <div
          ref={lista}
          className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 pb-3"
        >
          {/* El fondo del activo vive detrás de los ítems y se desliza; nunca tapa el icono ni el texto. */}
          <span
            aria-hidden="true"
            hidden={!visible}
            style={estilo}
            className="pointer-events-none absolute top-0 left-0 rounded-md bg-sidebar-accent shadow-[inset_0_0_0_1px_rgb(226_191_125/0.16)] duration-300 ease-cajon motion-reduce:duration-0"
          />
          {secciones.map((seccion, numero) => (
            <div key={seccion.titulo}>
              {contraido ? (
                numero > 0 ? (
                  <span
                    aria-hidden="true"
                    className="mx-auto my-2 block h-px w-8 bg-sidebar-accent"
                  />
                ) : null
              ) : (
                <p
                  aria-hidden="true"
                  className={cn(
                    'pt-4 pb-1.5 pl-[28px] text-caption font-semibold whitespace-nowrap text-sidebar-muted',
                    numero === 0 && 'pt-1',
                    fundido,
                  )}
                >
                  {seccion.titulo}
                </p>
              )}
              <ul
                aria-label={seccion.titulo}
                className={cn('flex flex-col', contraido ? 'gap-1.5' : 'gap-0.5')}
              >
                {seccion.enlaces.map(({ a, texto, corto, icono: Icono }) => {
                  const activo = a === activa;
                  // D26 c: la cifra de pagos por validar abre la lista ya filtrada.
                  const pendientes = a === '/pagos' ? porValidar : 0;
                  return (
                    <li
                      key={a}
                      className="shrink-0 animate-fila escalonado"
                      style={{ '--i': indice++ } as CSSProperties}
                    >
                      <Link
                        ref={registrar(a)}
                        viewTransition
                        to={pendientes > 0 ? '/pagos?estado=REGISTRADO' : a}
                        aria-current={activo ? 'page' : undefined}
                        aria-label={
                          pendientes > 0 ? `${texto}, ${pendientes} por validar` : undefined
                        }
                        className={cn(
                          'group relative isolate flex rounded-md text-sidebar-foreground transition-colors duration-150 hover:bg-sidebar-accent/60 aria-[current=page]:text-sidebar-primary aria-[current=page]:hover:bg-transparent',
                          contraido
                            ? 'min-h-14 min-w-[72px] flex-col items-center justify-center gap-1 px-1 py-2 text-center text-mini leading-tight aria-[current=page]:font-bold'
                            : 'min-h-control items-center gap-3 pr-3 pl-[28px] text-label aria-[current=page]:font-semibold',
                        )}
                      >
                        <Icono
                          aria-hidden="true"
                          data-flip={a}
                          className={cn(
                            'shrink-0 transition-[color,transform] duration-150 ease-out group-hover:scale-[1.08] group-active:scale-[.94]',
                            contraido ? 'size-[22px]' : 'size-5',
                            activo
                              ? 'text-sidebar-primary'
                              : 'text-sidebar-muted group-hover:text-sidebar-foreground',
                          )}
                        />
                        {contraido && corto ? (
                          <span key="c" className={fundido}>
                            {corto}
                            <span className="sr-only">{texto.slice(corto.length)}</span>
                          </span>
                        ) : (
                          <span
                            key={contraido ? 'c' : 'e'}
                            className={cn('whitespace-nowrap', fundido)}
                          >
                            {texto}
                          </span>
                        )}
                        {pendientes > 0 ? (
                          <Pildora cifra={pendientes} contraido={contraido} />
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex shrink-0 flex-col gap-1 border-t border-sidebar-accent px-2 pt-3 pb-3">
          <TarjetaUsuario contraido={contraido} />
          <button
            type="button"
            onClick={() => {
              medir();
              alternar();
            }}
            className={cn(
              'group flex min-h-control items-center rounded-md text-label text-sidebar-muted transition-colors duration-150 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
              contraido ? 'mx-auto size-control justify-center' : 'w-full gap-3 pl-[28px]',
            )}
          >
            {contraido ? (
              <>
                <PanelLeftOpen aria-hidden="true" data-flip="alternar" className="size-5" />
                <span className="sr-only">Expandir menú</span>
              </>
            ) : (
              <>
                <PanelLeftClose aria-hidden="true" data-flip="alternar" className="size-5" />
                <span className={cn('whitespace-nowrap', fundido)}>Contraer menú</span>
              </>
            )}
          </button>
        </div>
      </div>
    </nav>
  );
}
