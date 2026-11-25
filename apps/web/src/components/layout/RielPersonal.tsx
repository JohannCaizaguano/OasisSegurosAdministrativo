import type { Rol } from '@oasis/shared';
import {
  CalendarClock,
  Cog,
  FileText,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

import isologo from '@/assets/isologo-oasis.png';
import { usePagosPorValidar } from '@/features/pagos/hooks';

interface Enlace {
  a: string;
  texto: string;
  icono: LucideIcon;
  roles: Rol[];
}

/**
 * Orden del riel (DESIGN.md §Navigation): Inicio, Clientes, Pólizas, Pagos, Cartera, Recibos y,
 * para el administrador, Admin. «Reportes» entra en S8; «Verificar recibo» deja de ser un ítem y
 * Aseguradoras, Usuarios y Bitácora viven en el hub Admin.
 */
const ENLACES: Enlace[] = [
  { a: '/', texto: 'Inicio', icono: LayoutDashboard, roles: ['ADMIN', 'OPERADOR'] },
  { a: '/clientes', texto: 'Clientes', icono: Users, roles: ['ADMIN', 'OPERADOR'] },
  { a: '/polizas', texto: 'Pólizas', icono: ShieldCheck, roles: ['ADMIN', 'OPERADOR'] },
  { a: '/pagos', texto: 'Pagos', icono: FileText, roles: ['ADMIN', 'OPERADOR'] },
  { a: '/cartera', texto: 'Cartera', icono: CalendarClock, roles: ['ADMIN', 'OPERADOR'] },
  { a: '/recibos', texto: 'Recibos', icono: Receipt, roles: ['ADMIN', 'OPERADOR'] },
  // ponytail: la píldora de Admin. cuenta recibos fallidos y saldo bajo; la SPA aún no tiene ese
  // dato, así que el ítem va sin píldora.
  { a: '/admin', texto: 'Admin.', icono: Cog, roles: ['ADMIN'] },
];

function estaActivo({ a }: Enlace, ruta: string): boolean {
  if (a === '/') {
    return ruta === '/';
  }
  return ruta === a || ruta.startsWith(`${a}/`);
}

/**
 * Riel de 92 px en la noche del oasis (DESIGN.md §Navigation). Por debajo de 760 px pasa a una
 * barra superior horizontal con desplazamiento. La cuenta vive en la cabecera, no aquí.
 */
export function RielPersonal({ rol }: { rol: Rol }) {
  const { pathname } = useLocation();
  const enlaces = ENLACES.filter((enlace) => enlace.roles.includes(rol));
  const porValidar = usePagosPorValidar(rol !== 'CLIENTE').data?.meta.total ?? 0;

  return (
    <nav
      aria-label="Navegación principal"
      data-superficie="noche"
      data-barra="riel"
      className="sticky top-0 z-30 flex items-center gap-1 overflow-x-auto bg-sidebar p-2 text-sidebar-foreground riel:h-dvh riel:w-riel riel:shrink-0 riel:flex-col riel:items-stretch riel:gap-1.5 riel:overflow-x-hidden riel:overflow-y-auto riel:px-2 riel:py-[18px]"
    >
      <img
        src={isologo}
        alt="Oasis Seguros"
        width={52}
        height={52}
        className="mr-1.5 size-10 shrink-0 object-contain riel:mx-auto riel:mb-3 riel:size-[52px]"
      />
      <ul className="flex gap-1 riel:flex-col riel:gap-1.5">
        {enlaces.map((enlace) => {
          const { a, texto, icono: Icono } = enlace;
          const activo = estaActivo(enlace, pathname);
          // D26 c: la cifra de pagos por validar abre la lista ya filtrada.
          const pendientes = a === '/pagos' ? porValidar : 0;
          return (
            <li key={a} className="shrink-0">
              <Link
                to={pendientes > 0 ? '/pagos?estado=REGISTRADO' : a}
                aria-current={activo ? 'page' : undefined}
                aria-label={pendientes > 0 ? `${texto}, ${pendientes} por validar` : undefined}
                className="relative flex min-h-[52px] min-w-[72px] flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-center text-mini leading-tight text-sidebar-foreground hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-bold aria-[current=page]:text-sidebar-primary riel:min-h-14"
              >
                <Icono
                  aria-hidden="true"
                  className={
                    activo ? 'size-[22px] text-sidebar-primary' : 'size-[22px] text-sidebar-muted'
                  }
                />
                {texto}
                {pendientes > 0 ? (
                  <span
                    aria-hidden="true"
                    data-testid="pildora-por-validar"
                    className="cifra absolute top-1 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-sidebar-primary px-1.5 text-mini leading-none font-bold text-sidebar-primary-foreground"
                  >
                    {pendientes > 99 ? '99+' : pendientes}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
