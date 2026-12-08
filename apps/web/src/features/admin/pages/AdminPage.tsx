import type { IndicadoresPersonal } from '@oasis/shared';
import {
  Activity,
  Anchor,
  Building2,
  ScrollText,
  Tags,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { lazy, Suspense, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, EsqueletoTabla } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { useIndicador } from '@/components/layout/use-indicador';
import { useIndicadores, useSaldoOperadora } from '@/features/dashboard/hooks';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { cn } from '@/lib/utils';

import { useResumenAdmin, type ResumenAdmin } from '../hooks';

const AseguradorasPage = lazy(() =>
  import('@/features/aseguradoras/pages/AseguradorasPage').then((modulo) => ({
    default: modulo.AseguradorasPage,
  })),
);
const BitacoraPage = lazy(() =>
  import('@/features/auditoria/pages/BitacoraPage').then((modulo) => ({
    default: modulo.BitacoraPage,
  })),
);
const CatalogosTab = lazy(() =>
  import('@/features/catalogos/CatalogosTab').then((modulo) => ({
    default: modulo.CatalogosTab,
  })),
);
const RecibosAnclaje = lazy(() =>
  import('@/features/dashboard/components/RecibosAnclaje').then((modulo) => ({
    default: modulo.RecibosAnclaje,
  })),
);
const SistemaTab = lazy(() =>
  import('@/features/sistema/SistemaTab').then((modulo) => ({
    default: modulo.SistemaTab,
  })),
);
const SaludAnclaje = lazy(() =>
  import('@/features/dashboard/components/SaludAnclaje').then((modulo) => ({
    default: modulo.SaludAnclaje,
  })),
);
const UsuariosPage = lazy(() =>
  import('@/features/usuarios/pages/UsuariosPage').then((modulo) => ({
    default: modulo.UsuariosPage,
  })),
);

function CargandoPestana() {
  return (
    <div role="status" aria-live="polite" className="rounded-lg bg-card p-4 shadow-sm">
      <span className="sr-only">Cargando sección de administración…</span>
      <EsqueletoTabla filas={4} />
    </div>
  );
}

type Pestana = 'usuarios' | 'bitacora' | 'aseguradoras' | 'catalogos' | 'anclaje' | 'sistema';

const PESTANAS: {
  id: Pestana;
  texto: string;
  icono: LucideIcon;
  contador: (resumen: ResumenAdmin) => number | undefined;
}[] = [
  { id: 'usuarios', texto: 'Usuarios', icono: UsersRound, contador: (r) => r.usuarios?.total },
  { id: 'bitacora', texto: 'Bitácora', icono: ScrollText, contador: (r) => r.eventosSemana },
  { id: 'aseguradoras', texto: 'Aseguradoras', icono: Building2, contador: (r) => r.aseguradoras },
  { id: 'catalogos', texto: 'Catálogos', icono: Tags, contador: () => undefined },
  // El anclaje no lleva cifra: sus alertas se dicen en el texto de la píldora.
  { id: 'anclaje', texto: 'Anclaje', icono: Anchor, contador: () => undefined },
  { id: 'sistema', texto: 'Sistema', icono: Activity, contador: () => undefined },
];

const POR_DEFECTO: Pestana = 'usuarios';

function Cifra({ children }: { children: ReactNode }) {
  return <span className="cifra font-semibold text-foreground">{children}</span>;
}

/** Una frase con las cifras reales del hub; mientras cargan, la descripción de siempre. */
function Resumen({ resumen }: { resumen: ResumenAdmin }) {
  const { usuarios, eventosHoy, aseguradoras } = resumen;
  if (!usuarios || eventosHoy === undefined || aseguradoras === undefined) {
    return (
      <>Usuarios del personal, bitácora, aseguradoras y estado del anclaje en un solo lugar.</>
    );
  }
  return (
    <span data-testid="resumen-admin" className="animate-aviso">
      <Cifra>{usuarios.activos}</Cifra>{' '}
      {usuarios.activos === 1 ? 'usuario activo' : 'usuarios activos'} de{' '}
      <Cifra>{usuarios.total}</Cifra>, <Cifra>{eventosHoy}</Cifra>{' '}
      {eventosHoy === 1 ? 'evento' : 'eventos'} hoy en la bitácora y <Cifra>{aseguradoras}</Cifra>{' '}
      {aseguradoras === 1 ? 'aseguradora' : 'aseguradoras'} en el catálogo.
    </span>
  );
}

/** Lo que la píldora de Anclaje dice en palabras: el color solo no basta (DESIGN.md §Administración). */
function alertasDeAnclaje(
  recibos: IndicadoresPersonal['recibos'] | undefined,
  saldoBajo: boolean,
): string[] {
  const alertas: string[] = [];
  if (recibos && recibos.fallidos > 0) {
    alertas.push(
      recibos.fallidos === 1 ? '1 recibo fallido' : `${recibos.fallidos} recibos fallidos`,
    );
  }
  if (saldoBajo) {
    alertas.push('saldo bajo');
  }
  return alertas;
}

/** Salud del anclaje y los recibos que esperan o fallaron: lo que el administrador revisa aquí. */
function PestanaAnclaje() {
  const indicadores = useIndicadores();

  return (
    <div className="grid items-start gap-5 min-[980px]:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <SaludAnclaje />
      {indicadores.data ? (
        <RecibosAnclaje recibos={indicadores.data.recibos} />
      ) : indicadores.error ? (
        <AvisoError error={indicadores.error} alReintentar={() => void indicadores.refetch()} />
      ) : (
        <div className="rounded-lg bg-card p-4 shadow-sm">
          <EsqueletoTabla filas={2} />
        </div>
      )}
    </div>
  );
}

/**
 * Hub **Admin.** (DESIGN.md §Administración): pestañas de píldora que montan las páginas que ya
 * existen, más el estado del anclaje. La pestaña vive en la URL y cada cambio suma una entrada,
 * así «atrás» vuelve a la anterior.
 */
export function AdminPage() {
  const filtros = useFiltrosEnUrl<'pestana'>();
  const activa = PESTANAS.find(({ id }) => id === filtros.leer('pestana'))?.id ?? POR_DEFECTO;
  const resumen = useResumenAdmin();
  const indicadores = useIndicadores();
  const saldo = useSaldoOperadora().data;
  const alertas = alertasDeAnclaje(
    indicadores.data?.recibos,
    saldo?.disponible ? saldo.bajoUmbral : false,
  );
  const { lista, registrar, estilo, visible } = useIndicador<HTMLDivElement>(activa);

  return (
    <div className="grid gap-5">
      <Encabezado titulo="Admin." descripcion={<Resumen resumen={resumen} />} />

      <nav
        aria-label="Secciones de administración"
        className="sin-barra -mx-4 -my-1 overflow-x-auto px-4 py-1 riel:mx-0 riel:my-0 riel:overflow-visible riel:px-0 riel:py-0"
      >
        <div ref={lista} className="relative flex w-max gap-2">
          {/* El fondo de la activa se desliza de una pestaña a otra, detrás del texto. */}
          <span
            aria-hidden="true"
            hidden={!visible}
            style={estilo}
            className="pointer-events-none absolute top-0 left-0 rounded-full bg-foreground duration-300 ease-cajon motion-reduce:duration-0"
          />
          {PESTANAS.map(({ id, texto, icono: Icono, contador }) => {
            const elegida = id === activa;
            const cuenta = contador(resumen);
            const avisos = id === 'anclaje' ? alertas : [];
            return (
              <Link
                viewTransition
                key={id}
                ref={registrar(id)}
                to={`/admin?pestana=${id}`}
                aria-current={elegida ? 'page' : undefined}
                className={cn(
                  'relative inline-flex min-h-control shrink-0 items-center gap-2 rounded-full pr-2.5 pl-3.5 text-label font-semibold whitespace-nowrap transition-[color,background-color,box-shadow] duration-150 active:scale-[.97]',
                  elegida
                    ? 'text-background'
                    : 'bg-card text-foreground shadow-sm hover:bg-secondary',
                  // Sin medir aún (primer cuadro o jsdom), la activa pinta su propio fondo.
                  elegida && !visible && 'bg-foreground',
                  cuenta === undefined && avisos.length === 0 && 'pr-4',
                )}
              >
                <Icono aria-hidden="true" className="size-[18px]" />
                {texto}
                {avisos.length > 0 ? (
                  <span className="text-caption font-semibold"> · {avisos.join(' · ')}</span>
                ) : null}
                {cuenta !== undefined ? (
                  <span
                    className={cn(
                      'cifra inline-flex h-6 min-w-6 animate-aviso items-center justify-center rounded-full px-1.5 text-caption font-semibold',
                      elegida
                        ? 'bg-sidebar-accent text-sidebar-primary'
                        : 'bg-secondary text-foreground',
                    )}
                  >
                    {cuenta}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* min-w-0: las listas de las pestañas no deben estirar la pista del grid. */}
      <section
        key={activa}
        aria-label={PESTANAS.find(({ id }) => id === activa)?.texto}
        className="min-w-0 animate-panel"
      >
        <Suspense fallback={<CargandoPestana />}>
          {activa === 'usuarios' ? <UsuariosPage incrustada /> : null}
          {activa === 'bitacora' ? <BitacoraPage incrustada /> : null}
          {activa === 'aseguradoras' ? <AseguradorasPage incrustada /> : null}
          {activa === 'catalogos' ? <CatalogosTab /> : null}
          {activa === 'anclaje' ? <PestanaAnclaje /> : null}
          {activa === 'sistema' ? <SistemaTab /> : null}
        </Suspense>
      </section>
    </div>
  );
}
