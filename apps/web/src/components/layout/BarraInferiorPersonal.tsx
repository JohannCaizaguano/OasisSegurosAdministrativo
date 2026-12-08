import type { Rol } from '@oasis/shared';
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  Cog,
  Ellipsis,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Receipt,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useLogout } from '@/features/auth/hooks';
import { usePagosPorValidar } from '@/features/pagos/hooks';
import { useAuthStore } from '@/lib/auth-store';

import { iniciales, ROL_EN_PALABRAS } from './cuenta';
import { destinoActivo, estaActivo } from './estaActivo';
import { useIndicador } from './use-indicador';
import { useRealce } from './use-realce';

interface Destino {
  a: string;
  texto: string;
  icono: LucideIcon;
}

const PRINCIPALES: Destino[] = [
  { a: '/', texto: 'Inicio', icono: LayoutDashboard },
  { a: '/pagos', texto: 'Pagos', icono: FileText },
  { a: '/polizas', texto: 'Pólizas', icono: ShieldCheck },
  { a: '/cartera', texto: 'Cartera', icono: CalendarClock },
];

const EN_HOJA: Destino[] = [
  { a: '/clientes', texto: 'Clientes', icono: Users },
  { a: '/recibos', texto: 'Recibos', icono: Receipt },
  { a: '/solicitudes-titular', texto: 'Solicitudes', icono: ClipboardList },
  { a: '/reportes', texto: 'Reportes', icono: BarChart3 },
];
const ADMIN: Destino = { a: '/admin', texto: 'Admin.', icono: Cog };

function activoEnHoja({ a }: Destino, ruta: string): boolean {
  return destinoActivo(a, ruta);
}

const REALCE: Keyframe[] = [
  { transform: 'scale(1)' },
  { transform: 'scale(1.22)' },
  { transform: 'scale(1)' },
];

const ENLACE_BARRA =
  'group flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-mini text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current=page]:font-bold aria-[current=page]:text-foreground';

function Insignia({ cifra }: { cifra: number }) {
  const ref = useRealce<HTMLSpanElement>(cifra, REALCE, { duration: 260, easing: 'ease-out' });
  return (
    // Tinta con texto blanco: el oro no se usa sobre el papel.
    <span
      ref={ref}
      aria-hidden="true"
      data-testid="pildora-por-validar-movil"
      className="cifra absolute -top-0.5 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-mini leading-none font-bold text-primary-foreground ring-2 ring-card"
    >
      {cifra > 99 ? '99+' : cifra}
    </span>
  );
}

function ContenidoBarra({
  icono: Icono,
  texto,
  insignia,
  registrar,
}: {
  icono: LucideIcon;
  texto: string;
  insignia?: number;
  registrar: (elemento: HTMLElement | null) => void;
}) {
  return (
    <>
      {/* La píldora del activo es una sola y se desliza detrás de este hueco (useIndicador). */}
      <span
        ref={registrar}
        className="relative grid h-8 w-14 place-items-center rounded-full transition-colors duration-150 group-hover:bg-secondary/60 group-aria-[current=page]:group-hover:bg-transparent"
      >
        <Icono
          aria-hidden="true"
          className="relative size-[22px] transition-transform duration-[120ms] ease-out group-active:scale-[.94]"
        />
        {insignia ? <Insignia cifra={insignia} /> : null}
      </span>
      {texto}
    </>
  );
}

function HojaMas({ rol, onCerrar }: { rol: Rol; onCerrar: () => void }) {
  const { pathname } = useLocation();
  const usuario = useAuthStore((estado) => estado.usuario);
  const logout = useLogout();
  const nombre = usuario?.nombre ?? 'Usuario';
  const destinos = rol === 'ADMIN' ? [...EN_HOJA, ADMIN] : EN_HOJA;

  return (
    <>
      <SheetTitle className="text-title font-bold">Más opciones</SheetTitle>
      <ul className="grid grid-cols-2 gap-3">
        {destinos.map((destino, indice) => {
          const { a, texto, icono: Icono } = destino;
          return (
            <li
              key={a}
              className="animate-fila escalonado"
              style={{ '--i': indice } as CSSProperties}
            >
              <Link
                viewTransition
                to={a}
                onClick={onCerrar}
                aria-current={activoEnHoja(destino, pathname) ? 'page' : undefined}
                className="group tarjeta-interactiva flex min-h-24 flex-col justify-between gap-3 rounded-lg bg-card p-4 text-cuerpo font-semibold shadow-sm aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
              >
                <span className="grid size-8 place-items-center rounded-md bg-secondary text-foreground group-aria-[current=page]:bg-primary-hover group-aria-[current=page]:text-primary-foreground">
                  <Icono aria-hidden="true" className="size-[18px]" />
                </span>
                {texto}
              </Link>
            </li>
          );
        })}
      </ul>
      <div
        className="grid animate-fila gap-1 border-t border-border pt-4 escalonado"
        style={{ '--i': destinos.length } as CSSProperties}
      >
        <div className="flex items-center gap-3 pb-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-title font-bold text-primary-foreground ring-4 ring-secondary"
          >
            {iniciales(nombre)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-cuerpo leading-tight font-semibold">{nombre}</p>
            <p className="truncate text-caption text-muted-foreground">{usuario?.email}</p>
            <p className="mt-1 inline-flex rounded-full bg-secondary px-2 py-px text-mini font-semibold text-muted-foreground">
              {ROL_EN_PALABRAS[rol]}
            </p>
          </div>
        </div>
        <Link
          viewTransition
          to="/cuenta#contrasena"
          onClick={onCerrar}
          aria-current={pathname === '/cuenta' ? 'page' : undefined}
          className="group flex min-h-control items-center gap-3 rounded-md px-2 py-1 text-cuerpo transition-colors duration-150 hover:bg-secondary aria-[current=page]:font-bold"
        >
          <span className="grid size-8 place-items-center rounded-md bg-secondary text-muted-foreground transition-colors duration-150 group-hover:bg-card group-hover:text-foreground">
            <KeyRound aria-hidden="true" className="size-[18px]" />
          </span>
          Cambiar contraseña
        </Link>
        <button
          type="button"
          onClick={() => {
            onCerrar();
            logout.mutate(null);
          }}
          className="group flex min-h-control items-center gap-3 rounded-md px-2 py-1 text-left text-cuerpo text-destructive transition-colors duration-150 hover:bg-estado-error-fondo"
        >
          <span className="grid size-8 place-items-center rounded-md bg-estado-error-fondo transition-colors duration-150 group-hover:bg-card">
            <LogOut aria-hidden="true" className="size-[18px]" />
          </span>
          Cerrar sesión
        </button>
      </div>
    </>
  );
}

/**
 * Barra inferior del personal bajo 760 px (DESIGN.md §Navigation): cuatro destinos y «Más», que
 * abre una hoja con el resto y la cuenta. Desde 760 px la reemplaza el riel.
 */
export function BarraInferiorPersonal({ rol }: { rol: Rol }) {
  const { pathname } = useLocation();
  const [abierta, setAbierta] = useState(false);
  const porValidar = usePagosPorValidar(true).data?.meta.total ?? 0;
  const destinosHoja = rol === 'ADMIN' ? [...EN_HOJA, ADMIN] : EN_HOJA;
  const masActivo =
    destinosHoja.some((destino) => activoEnHoja(destino, pathname)) || pathname === '/cuenta';
  const activa =
    PRINCIPALES.find((destino) => estaActivo(destino, pathname))?.a ?? (masActivo ? 'mas' : null);
  const { lista, registrar, estilo, visible } = useIndicador<HTMLDivElement>(activa);

  return (
    <nav
      aria-label="Navegación del personal"
      data-barra="personal"
      data-no-imprimir
      className="fixed inset-x-0 bottom-0 z-30 [view-transition-name:barra-personal] bg-card pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--border)] riel:hidden"
    >
      <div ref={lista} className="relative">
        <span
          aria-hidden="true"
          hidden={!visible}
          style={estilo}
          className="pointer-events-none absolute top-0 left-0 rounded-full bg-secondary duration-300 ease-cajon motion-reduce:duration-0"
        />
        <ul className="grid grid-cols-5">
          {PRINCIPALES.map((destino) => {
            const { a, texto, icono } = destino;
            const activo = estaActivo(destino, pathname);
            const pendientes = a === '/pagos' ? porValidar : 0;
            return (
              <li key={a}>
                <Link
                  viewTransition
                  to={pendientes > 0 ? '/pagos?estado=REGISTRADO' : a}
                  aria-current={activo ? 'page' : undefined}
                  aria-label={pendientes > 0 ? `${texto}, ${pendientes} por validar` : undefined}
                  className={ENLACE_BARRA}
                >
                  <ContenidoBarra
                    icono={icono}
                    texto={texto}
                    insignia={pendientes}
                    registrar={registrar(a)}
                  />
                </Link>
              </li>
            );
          })}
          <li>
            <Sheet open={abierta} onOpenChange={setAbierta}>
              <button
                type="button"
                onClick={() => setAbierta(true)}
                aria-haspopup="dialog"
                aria-expanded={abierta}
                aria-current={masActivo ? 'page' : undefined}
                className={ENLACE_BARRA}
              >
                <ContenidoBarra icono={Ellipsis} texto="Más" registrar={registrar('mas')} />
              </button>
              <SheetContent lado="abajo" aria-describedby={undefined}>
                <HojaMas rol={rol} onCerrar={() => setAbierta(false)} />
              </SheetContent>
            </Sheet>
          </li>
        </ul>
      </div>
    </nav>
  );
}
