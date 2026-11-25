import type { EstadoPoliza, OrdenPoliza, Poliza } from '@oasis/shared';
import { ESTADOS_POLIZA } from '@oasis/shared';
import { ArrowDown, ArrowUp, ArrowUpDown, MoreHorizontal, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { FranjaCifras } from '@/components/FranjaCifras';
import { LeyendaEstados } from '@/components/LeyendaEstados';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { Plazo } from '@/components/Plazo';
import { RamosApilados } from '@/components/RamosApilados';
import { presentacionDe } from '@/components/estados';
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
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SelectorCliente } from '@/features/clientes/components/SelectorCliente';
import { inicialesDe } from '@/features/clientes/nombre-cliente';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { FormularioPoliza } from '../components/FormularioPoliza';
import { PlanCuotasDialog } from '../components/PlanCuotasDialog';
import { useCambiarEstadoPoliza, useCatalogoAseguradoras, usePolizas } from '../hooks';

const TODAS = 'TODAS';

const CONFIRMACIONES: Record<
  'VENCIDA' | 'CANCELADA',
  { titulo: string; descripcion: string; boton: string }
> = {
  VENCIDA: {
    titulo: 'Marcar póliza como vencida',
    descripcion: 'Esta acción es definitiva: la póliza quedará vencida y no admitirá nuevos pagos.',
    boton: 'Marcar vencida',
  },
  CANCELADA: {
    titulo: 'Cancelar póliza',
    descripcion:
      'Esta acción es definitiva: la póliza quedará cancelada y no admitirá nuevos pagos.',
    boton: 'Cancelar póliza',
  },
};

const ICONOS_ORDEN = { ascending: ArrowUp, descending: ArrowDown, none: ArrowUpDown } as const;

export function PolizasPage() {
  const [clienteId, setClienteId] = useState<string | undefined>(undefined);
  const [generacionCliente, setGeneracionCliente] = useState(0);
  const [aseguradoraId, setAseguradoraId] = useState(TODAS);
  const [estado, setEstado] = useState<EstadoPoliza | typeof TODAS>(TODAS);
  const [orden, setOrden] = useState<OrdenPoliza>('recientes');
  const [pagina, setPagina] = useState(1);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState<Poliza | null>(null);
  const [planDe, setPlanDe] = useState<Poliza | null>(null);
  const [confirmacion, setConfirmacion] = useState<{
    poliza: Poliza;
    estado: 'VENCIDA' | 'CANCELADA';
  } | null>(null);

  const aseguradoraFiltro = aseguradoraId === TODAS ? undefined : aseguradoraId;
  const consulta = usePolizas({
    clienteId,
    aseguradoraId: aseguradoraFiltro,
    estado: estado === TODAS ? undefined : estado,
    orden,
    page: pagina,
    pageSize: 8,
  });
  const filtrosConteo = { clienteId, aseguradoraId: aseguradoraFiltro, pageSize: 1 };
  const vigentes = usePolizas({ ...filtrosConteo, estado: 'VIGENTE' });
  const vencidas = usePolizas({ ...filtrosConteo, estado: 'VENCIDA' });
  const canceladas = usePolizas({ ...filtrosConteo, estado: 'CANCELADA' });
  const aseguradoras = useCatalogoAseguradoras();
  const cambiarEstado = useCambiarEstadoPoliza();

  const polizas = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const confirmacionActual = confirmacion ? CONFIRMACIONES[confirmacion.estado] : null;
  const ariaSort =
    orden === 'fechaFinAsc' ? 'ascending' : orden === 'fechaFinDesc' ? 'descending' : 'none';
  const IconoOrden = ICONOS_ORDEN[ariaSort];
  const hayFiltros = clienteId !== undefined || aseguradoraId !== TODAS || estado !== TODAS;

  const columnas: ColumnaLista[] = [
    { clave: 'ramo', encabezado: 'Ramo', oculta: 'medio' },
    { clave: 'aseguradora', encabezado: 'Aseguradora', oculta: 'angosta' },
    {
      clave: 'vigencia',
      oculta: 'escritorio',
      encabezado: (
        <button
          type="button"
          onClick={alternarOrden}
          className="-mx-1.5 inline-flex min-h-control items-center gap-1.5 rounded-sm px-1.5 uppercase [font:inherit] hover:text-foreground"
          data-testid="orden-vigencia"
        >
          Vigencia
          <IconoOrden className="size-3.5" aria-hidden="true" />
        </button>
      ),
      ariaSort,
    },
    { clave: 'prima', encabezado: 'Prima', alineacion: 'derecha', oculta: 'medio' },
    { clave: 'estado', encabezado: 'Estado' },
    { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
  ];

  const filas: FilaLista[] = polizas.map((poliza) => ({
    id: poliza.id,
    identidad: {
      titulo: (
        <Link to={`/polizas/${poliza.id}`} className="text-link underline underline-offset-3">
          {poliza.numero}
        </Link>
      ),
      tituloTexto: poliza.numero,
      apoyo: poliza.clienteNombre ?? '—',
      avatar: { texto: inicialesDe(poliza.clienteNombre ?? poliza.numero), forma: 'circulo' },
    },
    celdas: [
      <RamosApilados ramos={[{ codigo: poliza.ramoCodigo, nombre: poliza.ramo }]} />,
      poliza.aseguradoraNombre ?? '—',
      <div className="flex flex-col gap-0.5">
        <span className="text-caption whitespace-nowrap text-muted-foreground">
          {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
        </span>
        <Plazo fecha={poliza.fechaFin} />
      </div>,
      <span className="cifra font-semibold whitespace-nowrap">
        {formatearMoneda(poliza.primaTotal)}
      </span>,
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          <EstadoInsignia dominio="poliza" estado={poliza.estado} />
          {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
        </div>
        {poliza.estado !== 'VIGENTE' ? (
          <p className="text-caption whitespace-normal text-muted-foreground">
            Solo lectura: la póliza ya no está vigente
          </p>
        ) : null}
      </div>,
      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
        <Button
          variant="quiet"
          size="sm"
          aria-label={`Plan de cuotas de ${poliza.numero}`}
          data-testid={`boton-cuotas-${poliza.id}`}
          onClick={() => setPlanDe(poliza)}
        >
          Cuotas
        </Button>
        {poliza.estado === 'VIGENTE' ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="quiet"
                size="icon"
                aria-label={`Acciones de ${poliza.numero}`}
                data-testid={`menu-poliza-${poliza.id}`}
              >
                <MoreHorizontal aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => abrirFormulario(poliza)}>Editar</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirmacion({ poliza, estado: 'VENCIDA' })}>
                Marcar vencida
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirmacion({ poliza, estado: 'CANCELADA' })}>
                Cancelar póliza
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>,
    ],
  }));

  function abrirFormulario(poliza: Poliza | null) {
    setEnEdicion(poliza);
    setFormularioAbierto(true);
  }

  function alternarOrden() {
    setOrden((actual) => (actual === 'fechaFinAsc' ? 'fechaFinDesc' : 'fechaFinAsc'));
    setPagina(1);
  }

  function cambiarCifra(clave: string | null) {
    const siguiente = clave ?? TODAS;
    setEstado(ESTADOS_POLIZA.find((valor) => valor === siguiente) ?? TODAS);
    setPagina(1);
  }

  function limpiarFiltros() {
    setClienteId(undefined);
    setAseguradoraId(TODAS);
    setEstado(TODAS);
    setOrden('recientes');
    setPagina(1);
    // El combobox es no controlado: remontarlo vacía el texto y la selección.
    setGeneracionCliente((valor) => valor + 1);
  }

  function confirmarEstado() {
    if (!confirmacion) {
      return;
    }
    cambiarEstado.mutate({
      id: confirmacion.poliza.id,
      datos: { estado: confirmacion.estado },
    });
    setConfirmacion(null);
  }

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Pólizas"
        descripcion="Pólizas colocadas por el bróker y su estado de vigencia."
      >
        <Button data-testid="boton-nueva-poliza" onClick={() => abrirFormulario(null)}>
          <Plus aria-hidden="true" />
          Nueva póliza
        </Button>
      </Encabezado>

      {/* ponytail: falta un filtro `enMora` en `GET /polizas`; la tarjeta de noche vuelve cuando el API lo exponga. */}
      <FranjaCifras
        cifras={[
          { clave: 'VIGENTE', etiqueta: 'Vigentes', valor: vigentes.data?.meta.total ?? 0 },
          { clave: 'VENCIDA', etiqueta: 'Vencidas', valor: vencidas.data?.meta.total ?? 0 },
          { clave: 'CANCELADA', etiqueta: 'Canceladas', valor: canceladas.data?.meta.total ?? 0 },
        ]}
        activa={estado === TODAS ? null : estado}
        alCambiar={cambiarCifra}
      />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-end gap-3">
            <p className="mr-auto text-label font-semibold" data-testid="conteo-polizas">
              {meta ? `${meta.total} pólizas` : 'Pólizas'}
            </p>

            <div className="grid w-full gap-1.5 sm:w-64">
              <Label htmlFor="filtro-cliente-polizas">Cliente</Label>
              <SelectorCliente
                key={`filtro-cliente-${generacionCliente}`}
                id="filtro-cliente-polizas"
                onChange={(id) => {
                  setClienteId(id);
                  setPagina(1);
                }}
              />
            </div>

            <div className="grid w-full gap-1.5 sm:w-56">
              <Label htmlFor="filtro-aseguradora-polizas">Aseguradora</Label>
              <Select
                value={aseguradoraId}
                onValueChange={(valor) => {
                  setAseguradoraId(valor);
                  setPagina(1);
                }}
              >
                <SelectTrigger id="filtro-aseguradora-polizas">
                  <SelectValue placeholder="Aseguradora" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODAS}>Todas las aseguradoras</SelectItem>
                  {(aseguradoras.data?.data ?? []).map((aseguradora) => (
                    <SelectItem key={aseguradora.id} value={aseguradora.id}>
                      {aseguradora.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid w-full gap-1.5 sm:w-44">
              <Label htmlFor="filtro-estado-polizas">Estado</Label>
              <Select value={estado} onValueChange={(valor) => cambiarCifra(valor)}>
                <SelectTrigger id="filtro-estado-polizas">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODAS}>Todos los estados</SelectItem>
                  {ESTADOS_POLIZA.map((valor) => (
                    <SelectItem key={valor} value={valor}>
                      {presentacionDe('poliza', valor).texto}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button type="button" variant="quiet" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {consulta.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : consulta.error ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : filas.length > 0 ? (
            <ListaDatos columnas={columnas} filas={filas} etiqueta="Pólizas" />
          ) : (
            <AvisoVacio
              descripcion={
                hayFiltros
                  ? 'Pruebe con otro cliente, otra aseguradora u otro estado.'
                  : 'Aún no hay pólizas registradas en el bróker.'
              }
              accion={
                hayFiltros ? (
                  <Button type="button" variant="quiet" size="sm" onClick={limpiarFiltros}>
                    Quitar filtros
                  </Button>
                ) : undefined
              }
            >
              {hayFiltros ? 'Sin pólizas que coincidan con los filtros' : 'Sin pólizas registradas'}
            </AvisoVacio>
          )}
        </CardContent>
      </Card>

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={pagina}
          pageSize={8}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}

      <LeyendaEstados dominio="poliza" />

      <Dialog
        open={formularioAbierto}
        onOpenChange={(abierto) => {
          setFormularioAbierto(abierto);
          if (!abierto) {
            setEnEdicion(null);
          }
        }}
      >
        <DialogContent
          onEscapeKeyDown={(evento) => {
            // D16: si el foco está en un combobox con su lista abierta, Escape lo cierra
            // a él. Radix escucha en `document` en captura antes que React y respeta
            // `defaultPrevented`, así que aquí se impide que además cierre el diálogo.
            const objetivo = evento.target;
            if (
              objetivo instanceof HTMLElement &&
              objetivo.matches('[role="combobox"][aria-expanded="true"]')
            ) {
              evento.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{enEdicion ? 'Editar póliza' : 'Nueva póliza'}</DialogTitle>
            <DialogDescription>
              {enEdicion
                ? `Póliza ${enEdicion.numero} de ${enEdicion.clienteNombre ?? 'un cliente'}. El cliente no se puede cambiar.`
                : 'La póliza se registra como vigente; la prima debe ser mayor que cero.'}
            </DialogDescription>
          </DialogHeader>
          <FormularioPoliza
            key={enEdicion?.id ?? 'nueva'}
            poliza={enEdicion ?? undefined}
            alGuardar={() => {
              setFormularioAbierto(false);
              setEnEdicion(null);
            }}
          />
        </DialogContent>
      </Dialog>

      {planDe && (
        <PlanCuotasDialog
          key={planDe.id}
          poliza={planDe}
          abierto
          alCambiarAbierto={(abierto) => !abierto && setPlanDe(null)}
        />
      )}

      <AlertDialog
        open={confirmacion !== null}
        onOpenChange={(abierto) => {
          if (!abierto) {
            setConfirmacion(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacionActual?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacionActual?.descripcion}
              {confirmacion ? ` Póliza: ${confirmacion.poliza.numero}.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="danger"
              onClick={confirmarEstado}
              disabled={cambiarEstado.isPending}
              data-testid="confirmar-accion-poliza"
            >
              {confirmacionActual?.boton}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
