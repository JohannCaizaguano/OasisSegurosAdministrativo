import type { Aseguradora } from '@oasis/shared';
import { FileText, MoreHorizontal, Pencil, Plus } from 'lucide-react';
import { useDeferredValue, useState, type CSSProperties } from 'react';

import { CampoBusqueda } from '@/components/CampoBusqueda';
import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { Paginacion } from '@/components/Paginacion';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useIndicadores } from '@/features/dashboard/hooks';
import { useAuthStore } from '@/lib/auth-store';
import { formatearMoneda, formatearSoloFecha } from '@/lib/format';

import { FormularioAseguradora } from '../components/FormularioAseguradora';
import { useAseguradoras } from '../hooks';

/** Monograma de la aseguradora: iniciales de las palabras con peso, sin «del» ni «S.A.». */
function monograma(nombre: string): string {
  const palabras = nombre
    .split(/\s+/)
    .filter((palabra) => palabra.length > 3 && !palabra.includes('.'));
  if (palabras.length >= 2) {
    return `${palabras[0]?.charAt(0) ?? ''}${palabras[1]?.charAt(0) ?? ''}`.toUpperCase();
  }
  return (palabras[0] ?? nombre).slice(0, 2).toUpperCase();
}

interface TarjetaProps {
  aseguradora: Aseguradora;
  indice: number;
  segmento?: { polizas: number; primaVigente: string; pendiente: string };
  cargandoSegmento: boolean;
  alEditar?: () => void;
}

function TarjetaAseguradora({
  aseguradora,
  indice,
  segmento,
  cargandoSegmento,
  alEditar,
}: TarjetaProps) {
  const polizas = segmento?.polizas ?? 0;
  return (
    <li style={{ '--i': indice } as CSSProperties} className="animate-fila escalonado">
      <article
        aria-label={aseguradora.nombre}
        className="group grid h-full gap-4 rounded-lg bg-card p-4 shadow-sm tarjeta-interactiva"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-md bg-sidebar font-heading text-title font-bold text-sidebar-primary shadow-noche"
          >
            {monograma(aseguradora.nombre)}
          </span>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <h3 className="text-label font-bold text-balance break-words">{aseguradora.nombre}</h3>
            <p className="text-caption text-muted-foreground">
              RUC <span className="cifra text-foreground">{aseguradora.ruc}</span>
            </p>
          </div>
          {alEditar ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="quiet"
                  size="icon"
                  aria-label={`Acciones de ${aseguradora.nombre}`}
                  data-testid={`menu-aseguradora-${aseguradora.id}`}
                  className="-mt-1 -mr-1 shrink-0 bg-transparent hover:bg-secondary"
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={alEditar}>
                  <Pencil aria-hidden="true" />
                  Editar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
          <div className="grid gap-0.5">
            <dt className="text-caption text-muted-foreground">Cartera vigente</dt>
            <dd className="flex items-center gap-1.5 text-label font-semibold">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              {cargandoSegmento ? (
                <Skeleton className="h-4 w-20" />
              ) : (
                <span>
                  <span className="cifra">{polizas}</span>{' '}
                  {polizas === 1 ? 'póliza vigente' : 'pólizas vigentes'}
                </span>
              )}
            </dd>
          </div>
          <div className="grid gap-0.5 text-right">
            <dt className="text-caption text-muted-foreground">Prima vigente</dt>
            <dd className="cifra text-label font-semibold">
              {cargandoSegmento ? (
                <Skeleton className="ml-auto h-4 w-16" />
              ) : (
                formatearMoneda(segmento?.primaVigente ?? '0')
              )}
            </dd>
          </div>
        </dl>
        <p className="-mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 text-caption text-muted-foreground">
          <span>
            Pendiente{' '}
            <span className="cifra font-semibold text-foreground">
              {formatearMoneda(segmento?.pendiente ?? '0')}
            </span>
          </span>
          <span>
            Desde <span className="cifra">{formatearSoloFecha(aseguradora.createdAt)}</span>
          </span>
        </p>
      </article>
    </li>
  );
}

export function AseguradorasPage({ incrustada = false }: { incrustada?: boolean }) {
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState<Aseguradora | null>(null);

  // Diferir el término evita una consulta por pulsación sin agregar un debounce.
  const qDiferida = useDeferredValue(q);
  const consulta = useAseguradoras(qDiferida, pagina);
  // Las pólizas y la prima por aseguradora ya llegan en los indicadores del inicio (misma caché).
  const indicadores = useIndicadores();
  const actor = useAuthStore((estado) => estado.usuario);
  const esAdmin = actor?.rol === 'ADMIN';

  const aseguradoras = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const segmentos = new Map((indicadores.data?.porAseguradora ?? []).map((s) => [s.id, s]));

  function abrirFormulario(aseguradora: Aseguradora | null) {
    setEnEdicion(aseguradora);
    setFormularioAbierto(true);
  }

  const botonNueva = esAdmin ? (
    <Button data-testid="boton-nueva-aseguradora" onClick={() => abrirFormulario(null)}>
      <Plus aria-hidden="true" />
      Nueva aseguradora
    </Button>
  ) : null;

  return (
    <div className="grid gap-5">
      {incrustada ? null : (
        <Encabezado
          titulo="Aseguradoras"
          descripcion="Datos de referencia de las pólizas; sin cuenta ni acceso al sistema."
        >
          {botonNueva}
        </Encabezado>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 className="text-title font-bold" aria-live="polite">
            {meta
              ? `${meta.total} ${meta.total === 1 ? 'aseguradora' : 'aseguradoras'}`
              : 'Aseguradoras'}
          </h2>
          <p className="text-caption text-muted-foreground">
            Cobran las primas y notifican los pagos; no tienen acceso al sistema.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <div className="min-w-0 flex-1 sm:w-72 sm:flex-none">
            <CampoBusqueda
              aria-label="Buscar aseguradoras"
              placeholder="Buscar por nombre o RUC"
              value={q}
              onChange={(evento) => {
                setQ(evento.target.value);
                setPagina(1);
              }}
            />
          </div>
          {incrustada ? botonNueva : null}
        </div>
      </div>

      {consulta.isLoading ? (
        <ul
          aria-hidden="true"
          className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]"
        >
          {Array.from({ length: 6 }, (_, indice) => (
            <li key={indice} className="grid gap-4 rounded-lg bg-card p-4 shadow-sm">
              <div className="flex gap-3">
                <Skeleton className="size-12 rounded-md" />
                <div className="grid flex-1 gap-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-10 w-full" />
            </li>
          ))}
        </ul>
      ) : consulta.error ? (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : aseguradoras.length === 0 ? (
        <div className="rounded-lg bg-card shadow-sm">
          <AvisoVacio
            descripcion={q ? 'Revise el nombre o el RUC escrito.' : undefined}
            accion={
              q ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => setQ('')}>
                  Quitar búsqueda
                </Button>
              ) : undefined
            }
          >
            {q
              ? 'No hay aseguradoras que coincidan con la búsqueda'
              : 'Sin aseguradoras registradas'}
          </AvisoVacio>
        </div>
      ) : (
        <ul
          aria-label="Aseguradoras"
          className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]"
        >
          {aseguradoras.map((aseguradora, indice) => (
            <TarjetaAseguradora
              key={aseguradora.id}
              aseguradora={aseguradora}
              indice={indice}
              segmento={segmentos.get(aseguradora.id)}
              cargandoSegmento={indicadores.isLoading}
              alEditar={esAdmin ? () => abrirFormulario(aseguradora) : undefined}
            />
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={pagina}
          pageSize={8}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}

      <Dialog
        open={formularioAbierto}
        onOpenChange={(abierto) => {
          setFormularioAbierto(abierto);
          if (!abierto) {
            setEnEdicion(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{enEdicion ? 'Editar aseguradora' : 'Nueva aseguradora'}</DialogTitle>
            <DialogDescription>
              {enEdicion
                ? 'El RUC identifica a la aseguradora ante el SRI.'
                : 'Registre el nombre y el RUC de 13 dígitos.'}
            </DialogDescription>
          </DialogHeader>
          <FormularioAseguradora
            key={enEdicion?.id ?? 'nueva'}
            aseguradora={enEdicion ?? undefined}
            alGuardar={() => {
              setFormularioAbierto(false);
              setEnEdicion(null);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
