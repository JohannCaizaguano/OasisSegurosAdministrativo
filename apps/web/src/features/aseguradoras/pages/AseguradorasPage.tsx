import type { Aseguradora } from '@oasis/shared';
import { MoreHorizontal, Pencil, Plus, Power, RotateCcw } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';

import { CampoBusqueda } from '@/components/CampoBusqueda';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { Encabezado } from '@/components/layout/Encabezado';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { useAseguradoras, useDesactivarAseguradora, useReactivarAseguradora } from '../hooks';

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

const COLUMNAS: ColumnaLista[] = [
  { clave: 'cartera', encabezado: 'Cartera vigente', oculta: 'medio' },
  { clave: 'prima', encabezado: 'Prima vigente', oculta: 'medio', alineacion: 'derecha' },
  { clave: 'pendiente', encabezado: 'Pendiente', oculta: 'angosta', alineacion: 'derecha' },
  { clave: 'desde', encabezado: 'Desde', oculta: 'escritorio' },
  { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
];

interface Segmento {
  polizas: number;
  primaVigente: string;
  pendiente: string;
}

export function AseguradorasPage({ incrustada = false }: { incrustada?: boolean }) {
  const [q, setQ] = useState('');
  const [incluirInactivas, setIncluirInactivas] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState<Aseguradora | null>(null);
  const [confirmacion, setConfirmacion] = useState<{
    aseguradora: Aseguradora;
    accion: 'desactivar' | 'reactivar';
  } | null>(null);

  // Diferir el término evita una consulta por pulsación sin agregar un debounce.
  const qDiferida = useDeferredValue(q);
  const consulta = useAseguradoras(qDiferida, pagina, incluirInactivas);
  const desactivar = useDesactivarAseguradora();
  const reactivar = useReactivarAseguradora();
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

  /** Cartera y prima llegan de los indicadores; mientras tanto, la casilla se rellena sola. */
  function cifraSegmento(segmento: Segmento | undefined, cifra: (s: Segmento) => string) {
    if (indicadores.isLoading) {
      return <Skeleton className="h-4 w-20" />;
    }
    return <span className="cifra">{segmento ? cifra(segmento) : '—'}</span>;
  }

  const filas: FilaLista[] = aseguradoras.map((aseguradora) => {
    const segmento = segmentos.get(aseguradora.id);
    return {
      id: aseguradora.id,
      identidad: {
        avatar: { texto: monograma(aseguradora.nombre), forma: 'cuadrado' },
        titulo: (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Link
              viewTransition
              to={`/aseguradoras/${aseguradora.id}`}
              className="text-link underline underline-offset-3 transition-[text-decoration-thickness] hover:decoration-2"
            >
              {aseguradora.nombre}
            </Link>
            {aseguradora.activo === false ? (
              <EstadoInsignia dominio="cliente" estado="DESACTIVADO" />
            ) : null}
          </span>
        ),
        tituloTexto: aseguradora.nombre,
        apoyo: (
          <>
            RUC <span className="cifra">{aseguradora.ruc}</span>
          </>
        ),
      },
      // El teléfono conserva la cartera: es lo que se consulta de una aseguradora.
      resumen: (
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            <span className="cifra">{segmento?.polizas ?? 0}</span>{' '}
            {(segmento?.polizas ?? 0) === 1 ? 'póliza' : 'pólizas'} ·{' '}
            {formatearMoneda(segmento?.primaVigente ?? '0')}
          </span>
        </span>
      ),
      celdas: [
        <span className="whitespace-nowrap">
          {cifraSegmento(segmento, (s) => String(s.polizas))}{' '}
          {(segmento?.polizas ?? 0) === 1 ? 'póliza vigente' : 'pólizas vigentes'}
        </span>,
        cifraSegmento(segmento, (s) => formatearMoneda(s.primaVigente)),
        cifraSegmento(segmento, (s) => formatearMoneda(s.pendiente)),
        <span className="cifra text-caption text-muted-foreground">
          {formatearSoloFecha(aseguradora.createdAt)}
        </span>,
        esAdmin ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="quiet"
                size="icon"
                aria-label={`Acciones de ${aseguradora.nombre}`}
                data-testid={`menu-aseguradora-${aseguradora.id}`}
              >
                <MoreHorizontal aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => abrirFormulario(aseguradora)}>
                <Pencil aria-hidden="true" />
                Editar
              </DropdownMenuItem>
              {aseguradora.activo === false ? (
                <DropdownMenuItem
                  onSelect={() => setConfirmacion({ aseguradora, accion: 'reactivar' })}
                >
                  <RotateCcw aria-hidden="true" />
                  Reactivar
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() => setConfirmacion({ aseguradora, accion: 'desactivar' })}
                >
                  <Power aria-hidden="true" />
                  Desactivar
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
      ],
    };
  });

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
          <label className="inline-flex min-h-control cursor-pointer items-center gap-2 text-label font-medium">
            <input
              type="checkbox"
              checked={incluirInactivas}
              onChange={(evento) => {
                setIncluirInactivas(evento.target.checked);
                setPagina(1);
              }}
              className="size-4 shrink-0 accent-foreground"
            />
            Incluir inactivas
          </label>
          {incrustada ? botonNueva : null}
        </div>
      </div>

      <div className="rounded-lg bg-card p-3 shadow-sm riel:px-5 riel:py-4">
        {consulta.isLoading ? (
          <EsqueletoTabla />
        ) : consulta.error ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : filas.length === 0 ? (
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
        ) : (
          <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Aseguradoras" />
        )}
      </div>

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

      <AlertDialog
        open={confirmacion !== null}
        onOpenChange={(abierto) => !abierto && setConfirmacion(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmacion?.accion === 'desactivar'
                ? `Desactivar ${confirmacion.aseguradora.nombre}`
                : `Reactivar ${confirmacion?.aseguradora.nombre ?? ''}`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacion?.accion === 'desactivar'
                ? 'Las pólizas existentes se conservan intactas; la aseguradora dejará de aparecer al registrar nuevas pólizas.'
                : 'La aseguradora volverá a estar disponible para nuevas pólizas.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={desactivar.isPending || reactivar.isPending}
              onClick={() => {
                if (!confirmacion) return;
                if (confirmacion.accion === 'desactivar') {
                  desactivar.mutate(confirmacion.aseguradora.id, {
                    onSettled: () => setConfirmacion(null),
                  });
                } else {
                  reactivar.mutate(confirmacion.aseguradora.id, {
                    onSettled: () => setConfirmacion(null),
                  });
                }
              }}
            >
              {confirmacion?.accion === 'desactivar' ? 'Desactivar' : 'Reactivar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
