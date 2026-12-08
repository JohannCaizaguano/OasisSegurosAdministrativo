import type { EstadoPoliza, OrdenPoliza, Poliza } from '@oasis/shared';
import { ESTADOS_POLIZA } from '@oasis/shared';
import { fechaEnGuayaquil } from '@oasis/shared';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  CalendarRange,
  CalendarX,
  Clock,
  Download,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  ShieldOff,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { BarraFiltros, type ChipFiltro } from '@/components/BarraFiltros';
import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { FranjaCifras } from '@/components/FranjaCifras';
import { LeyendaEstados } from '@/components/LeyendaEstados';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { Plazo } from '@/components/Plazo';
import { presentacionDe } from '@/components/estados';
import { iconoDeRamo } from '@/components/ramos';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SelectorCliente } from '@/features/clientes/components/SelectorCliente';
import { useCliente } from '@/features/clientes/hooks';
import { nombreCliente } from '@/features/clientes/nombre-cliente';
import { useIndicadores } from '@/features/dashboard/hooks';
import { inicialesDe } from '@/features/clientes/nombre-cliente';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { useAbiertoDesdeUrl } from '@/lib/use-abierto-desde-url';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { cn } from '@/lib/utils';

import { FormularioPoliza } from '../components/FormularioPoliza';
import { PlanCuotasDialog } from '../components/PlanCuotasDialog';
import {
  useCambiarEstadoPoliza,
  useCatalogoAseguradoras,
  useExportarPolizasCsv,
  usePolizas,
} from '../hooks';
import { transcursoVigencia } from '../vigencia';

const TODAS = 'TODAS';
type ClaveFiltroUrl = 'venceEnDias' | 'venceDesde' | 'venceHasta' | 'estado' | 'ramoId';
const ERROR_RANGO_VENCIMIENTO = '«Vence hasta» no puede ser anterior a «Vence desde»';

/** HU-67: texto corto de días para vencer en filas vigentes. */
function DiasParaVencer({ dias, className }: { dias: number; className?: string }) {
  const texto =
    dias === 0
      ? 'Vence hoy'
      : dias === 1
        ? 'En 1 día'
        : dias > 1
          ? `En ${dias} días`
          : dias === -1
            ? 'Venció hace 1 día'
            : `Venció hace ${Math.abs(dias)} días`;
  const vencida = dias < 0;
  const proxima = dias >= 0 && dias <= 30;
  const Icono = vencida ? TriangleAlert : Clock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-caption whitespace-nowrap',
        vencida
          ? 'font-semibold text-estado-error'
          : proxima
            ? 'font-semibold text-estado-aviso'
            : 'text-muted-foreground',
        className,
      )}
    >
      <Icono aria-hidden="true" className="size-[13px] shrink-0" />
      {texto}
    </span>
  );
}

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

/** Ramo en una casilla neutra: el icono acelera la lectura y el nombre es el dato accesible. */
function RamoCasilla({ codigo, nombre }: { codigo: string; nombre: string }) {
  const { icono: Icono, clave } = iconoDeRamo(codigo);
  return (
    <span
      role="img"
      aria-label={nombre}
      title={nombre}
      data-ramo={clave}
      className="grid size-9 place-items-center rounded-md bg-secondary text-foreground transition-colors duration-150 group-hover:bg-card"
    >
      <Icono aria-hidden="true" className="size-[18px]" />
    </span>
  );
}

/** Fechas, barra fina de lo transcurrido y plazo en texto (el texto es el dato). */
function Vigencia({ poliza, hoy }: { poliza: Poliza; hoy: string }) {
  const transcurso = transcursoVigencia(poliza.fechaInicio, poliza.fechaFin, hoy);
  return (
    <div className="flex w-44 flex-col gap-1">
      <span className="cifra text-caption whitespace-nowrap text-muted-foreground">
        {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
      </span>
      <span
        aria-hidden="true"
        data-transcurso
        className="block h-1 w-full overflow-hidden rounded-full bg-secondary"
      >
        <span
          className={`block h-full origin-left animate-crecer-x rounded-full ${
            poliza.estado === 'VIGENTE' ? 'bg-foreground' : 'bg-input'
          }`}
          style={{ width: `${Math.round(transcurso * 100)}%` }}
        />
      </span>
      {poliza.estado === 'VIGENTE' ? (
        typeof poliza.diasParaVencer === 'number' ? (
          <DiasParaVencer dias={poliza.diasParaVencer} />
        ) : (
          <Plazo fecha={poliza.fechaFin} />
        )
      ) : (
        <span className="text-caption text-muted-foreground">
          {presentacionDe('poliza', poliza.estado).texto}
        </span>
      )}
    </div>
  );
}

function textoPorcentaje(parte: number, total: number): string | undefined {
  return total > 0 ? `${Math.round((parte / total) * 100)} % del total` : undefined;
}

const ICONOS_ORDEN = { ascending: ArrowUp, descending: ArrowDown, none: ArrowUpDown } as const;

export function PolizasPage() {
  const filtrosUrl = useFiltrosEnUrl<ClaveFiltroUrl>();
  const venceEnDiasParam = filtrosUrl.leer('venceEnDias');
  const venceEnDias: 30 | 60 | undefined =
    venceEnDiasParam === '30' ? 30 : venceEnDiasParam === '60' ? 60 : undefined;
  const venceDesde = filtrosUrl.leer('venceDesde');
  const venceHasta = filtrosUrl.leer('venceHasta');
  // HU-30: la tarjeta «Por ramo» del inicio abre esta lista con el ramo ya elegido.
  const ramoId = filtrosUrl.leer('ramoId');
  const rangoVencimientoInvalido = !!venceDesde && !!venceHasta && venceDesde > venceHasta;

  const [clienteId, setClienteId] = useState<string | undefined>(undefined);
  const [generacionCliente, setGeneracionCliente] = useState(0);
  const [aseguradoraId, setAseguradoraId] = useState(TODAS);
  // HU-30: las cifras del inicio abren la lista ya filtrada por estado.
  const estado: EstadoPoliza | typeof TODAS =
    ESTADOS_POLIZA.find((valor) => valor === filtrosUrl.leer('estado')) ?? TODAS;
  const [orden, setOrden] = useState<OrdenPoliza>('recientes');
  const [pagina, setPagina] = useState(1);
  const [formularioAbierto, setFormularioAbierto] = useAbiertoDesdeUrl();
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
    ramoId,
    estado: estado === TODAS ? undefined : estado,
    venceEnDias,
    venceDesde,
    venceHasta: rangoVencimientoInvalido ? undefined : venceHasta,
    orden,
    page: pagina,
    pageSize: 8,
  });
  const filtrosConteo = {
    clienteId,
    aseguradoraId: aseguradoraFiltro,
    ramoId,
    venceEnDias,
    venceDesde,
    venceHasta: rangoVencimientoInvalido ? undefined : venceHasta,
    pageSize: 1,
  };
  const vigentes = usePolizas({ ...filtrosConteo, estado: 'VIGENTE' });
  const vencidas = usePolizas({ ...filtrosConteo, estado: 'VENCIDA' });
  const canceladas = usePolizas({ ...filtrosConteo, estado: 'CANCELADA' });
  const aseguradoras = useCatalogoAseguradoras();
  const cambiarEstado = useCambiarEstadoPoliza();
  const exportarCsv = useExportarPolizasCsv();

  const polizas = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const confirmacionActual = confirmacion ? CONFIRMACIONES[confirmacion.estado] : null;
  const ariaSort =
    orden === 'fechaFinAsc' ? 'ascending' : orden === 'fechaFinDesc' ? 'descending' : 'none';
  const IconoOrden = ICONOS_ORDEN[ariaSort];
  const hayFiltros =
    clienteId !== undefined ||
    aseguradoraId !== TODAS ||
    ramoId !== undefined ||
    estado !== TODAS ||
    venceEnDias !== undefined ||
    venceDesde !== undefined ||
    venceHasta !== undefined;
  const hoy = fechaEnGuayaquil(new Date());
  const clienteElegido = useCliente(clienteId);
  // Las cifras globales del inicio solo valen sin filtro de cliente ni de aseguradora.
  const indicadores = useIndicadores();
  const resumenGlobal =
    clienteId === undefined &&
    aseguradoraFiltro === undefined &&
    ramoId === undefined &&
    venceEnDias === undefined &&
    venceDesde === undefined &&
    venceHasta === undefined
      ? indicadores.data?.polizas
      : undefined;
  const totalVigentes = vigentes.data?.meta.total;
  const totalVencidas = vencidas.data?.meta.total;
  const totalCanceladas = canceladas.data?.meta.total;
  const totalPolizas =
    totalVigentes !== undefined && totalVencidas !== undefined && totalCanceladas !== undefined
      ? totalVigentes + totalVencidas + totalCanceladas
      : undefined;
  const nombreAseguradora = aseguradoras.data?.data.find(
    (aseguradora) => aseguradora.id === aseguradoraFiltro,
  )?.nombre;
  const chips: ChipFiltro[] = [
    ...(clienteId
      ? [
          {
            clave: 'cliente',
            etiqueta: `Cliente: ${clienteElegido.data ? nombreCliente(clienteElegido.data) : 'elegido'}`,
            alQuitar: () => {
              setClienteId(undefined);
              setPagina(1);
              setGeneracionCliente((valor) => valor + 1);
            },
          },
        ]
      : []),
    ...(aseguradoraFiltro
      ? [
          {
            clave: 'aseguradora',
            etiqueta: `Aseguradora: ${nombreAseguradora ?? 'elegida'}`,
            alQuitar: () => {
              setAseguradoraId(TODAS);
              setPagina(1);
            },
          },
        ]
      : []),
    ...(ramoId
      ? [
          {
            clave: 'ramoId',
            etiqueta: 'Ramo: filtrado',
            alQuitar: () => {
              filtrosUrl.cambiar({ ramoId: undefined });
              setPagina(1);
            },
          },
        ]
      : []),
    ...(estado !== TODAS
      ? [
          {
            clave: 'estado',
            etiqueta: `Estado: ${presentacionDe('poliza', estado).texto}`,
            alQuitar: () => cambiarCifra(null),
          },
        ]
      : []),
    ...(venceEnDias !== undefined
      ? [
          {
            clave: 'venceEnDias',
            etiqueta: `Vencimiento: Por vencer en ${venceEnDias} días`,
            alQuitar: () => {
              filtrosUrl.cambiar({ venceEnDias: undefined });
              setPagina(1);
            },
          },
        ]
      : []),
    ...(venceDesde || venceHasta
      ? [
          {
            clave: 'rangoVencimiento',
            etiqueta: `Vence: ${venceDesde ? formatearFecha(venceDesde) : '…'} – ${venceHasta ? formatearFecha(venceHasta) : '…'}`,
            alQuitar: () => {
              filtrosUrl.cambiar({ venceDesde: undefined, venceHasta: undefined });
              setPagina(1);
            },
          },
        ]
      : []),
  ];
  const detalleVigentes = resumenGlobal
    ? `${formatearMoneda(resumenGlobal.primaVigente)} en primas · ${resumenGlobal.enMora} en mora`
    : undefined;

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
    { clave: 'saldo', encabezado: 'Saldo', alineacion: 'derecha', oculta: 'medio' },
    { clave: 'estado', encabezado: 'Estado' },
    { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
  ];

  const filas: FilaLista[] = polizas.map((poliza) => ({
    id: poliza.id,
    identidad: {
      titulo: (
        <Link
          viewTransition
          to={`/polizas/${poliza.id}`}
          className="cifra text-link underline underline-offset-3 transition-[text-decoration-thickness] hover:decoration-2"
        >
          {poliza.numero}
        </Link>
      ),
      tituloTexto: poliza.numero,
      apoyo: poliza.clienteNombre ?? '—',
      avatar: { texto: inicialesDe(poliza.clienteNombre ?? poliza.numero), forma: 'circulo' },
    },
    resumen: (
      <div className="flex flex-col gap-0.5">
        <span className="cifra text-label font-semibold whitespace-nowrap text-foreground">
          {formatearMoneda(poliza.primaTotal)}
        </span>
        <span className="cifra text-caption whitespace-nowrap">
          Saldo {formatearMoneda(poliza.saldo)}
        </span>
        {poliza.estado === 'VIGENTE' && typeof poliza.diasParaVencer === 'number' ? (
          <DiasParaVencer dias={poliza.diasParaVencer} className="items-start whitespace-normal" />
        ) : (
          <Plazo fecha={poliza.fechaFin} className="items-start whitespace-normal" />
        )}
      </div>
    ),
    celdas: [
      <RamoCasilla codigo={poliza.ramoCodigo} nombre={poliza.ramo} />,
      <span
        className="block max-w-[11rem] truncate text-label whitespace-nowrap"
        title={poliza.aseguradoraNombre ?? undefined}
      >
        {poliza.aseguradoraNombre ?? '—'}
      </span>,
      <Vigencia poliza={poliza} hoy={hoy} />,
      <span className="cifra font-semibold whitespace-nowrap">
        {formatearMoneda(poliza.primaTotal)}
      </span>,
      <span className="cifra font-semibold whitespace-nowrap">
        {formatearMoneda(poliza.saldo)}
      </span>,
      <div className="flex min-w-36 flex-col gap-1.5 max-riel:min-w-0 max-riel:items-end">
        <div className="flex flex-wrap gap-1.5 max-riel:flex-col max-riel:items-end">
          <EstadoInsignia dominio="poliza" estado={poliza.estado} />
          {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
        </div>
        {poliza.estado !== 'VIGENTE' ? (
          <p className="text-caption whitespace-nowrap text-muted-foreground">
            Solo lectura
            <span className="sr-only">: la póliza ya no está vigente</span>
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
          className="max-riel:w-control max-riel:px-0"
        >
          <CalendarRange aria-hidden="true" className="riel:hidden" />
          <span className="max-riel:sr-only">Cuotas</span>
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
    filtrosUrl.cambiar({
      estado: ESTADOS_POLIZA.find((valor) => valor === (clave ?? TODAS)),
    });
    setPagina(1);
  }

  function limpiarFiltros() {
    setClienteId(undefined);
    setAseguradoraId(TODAS);
    filtrosUrl.limpiar();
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
        icono={ShieldCheck}
        descripcion="Pólizas colocadas por el bróker y su estado de vigencia."
        meta={
          totalPolizas !== undefined
            ? `${totalPolizas} pólizas · ${totalVigentes} vigentes`
            : undefined
        }
      >
        <Button
          type="button"
          variant="secondary"
          disabled={exportarCsv.isPending}
          onClick={() =>
            exportarCsv.mutate({
              clienteId,
              aseguradoraId: aseguradoraFiltro,
              ramoId,
              estado: estado === TODAS ? undefined : estado,
              venceEnDias,
              venceDesde,
              venceHasta: rangoVencimientoInvalido ? undefined : venceHasta,
              orden,
            })
          }
        >
          <Download aria-hidden="true" />
          {exportarCsv.isPending ? 'Exportando…' : 'Exportar CSV'}
        </Button>
        <Button asChild variant="secondary">
          <Link viewTransition to="/importar">
            <Upload aria-hidden="true" />
            Importar
          </Link>
        </Button>
        <Button data-testid="boton-nueva-poliza" onClick={() => abrirFormulario(null)}>
          <Plus aria-hidden="true" />
          Nueva póliza
        </Button>
      </Encabezado>

      {/* ponytail: falta un filtro `enMora` en `GET /polizas`; la tarjeta de noche vuelve cuando el API lo exponga. */}
      <FranjaCifras
        nombre="Filtrar pólizas por estado"
        cifras={[
          {
            clave: 'VIGENTE',
            etiqueta: 'Vigentes',
            valor: totalVigentes ?? 0,
            icono: ShieldCheck,
            detalle: detalleVigentes ?? textoPorcentaje(totalVigentes ?? 0, totalPolizas ?? 0),
            proporcion: totalPolizas ? (totalVigentes ?? 0) / totalPolizas : undefined,
          },
          {
            clave: 'VENCIDA',
            etiqueta: 'Vencidas',
            valor: totalVencidas ?? 0,
            icono: CalendarX,
            detalle: textoPorcentaje(totalVencidas ?? 0, totalPolizas ?? 0),
            proporcion: totalPolizas ? (totalVencidas ?? 0) / totalPolizas : undefined,
          },
          {
            clave: 'CANCELADA',
            etiqueta: 'Canceladas',
            valor: totalCanceladas ?? 0,
            icono: Ban,
            detalle: textoPorcentaje(totalCanceladas ?? 0, totalPolizas ?? 0),
            proporcion: totalPolizas ? (totalCanceladas ?? 0) / totalPolizas : undefined,
          },
        ]}
        activa={estado === TODAS ? null : estado}
        alCambiar={cambiarCifra}
      />

      <LeyendaEstados dominio="poliza" />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <BarraFiltros
            conteo={
              <p className="text-label font-semibold" data-testid="conteo-polizas">
                {meta ? `${meta.total} pólizas` : 'Pólizas'}
              </p>
            }
            activos={
              [
                clienteId,
                aseguradoraFiltro,
                ramoId,
                estado !== TODAS,
                venceEnDias !== undefined,
                venceDesde !== undefined || venceHasta !== undefined,
              ].filter(Boolean).length
            }
            hayFiltros={hayFiltros}
            resultados={meta?.total}
            alLimpiar={limpiarFiltros}
            chips={chips}
          >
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

            <div className="grid w-full gap-1.5 sm:w-52">
              <Label htmlFor="filtro-vencimiento-polizas">Vencimiento</Label>
              <Select
                value={venceEnDias ? String(venceEnDias) : TODAS}
                onValueChange={(valor) => {
                  filtrosUrl.cambiar({
                    venceEnDias: valor === TODAS ? undefined : valor,
                    venceDesde: undefined,
                    venceHasta: undefined,
                  });
                  setPagina(1);
                }}
              >
                <SelectTrigger id="filtro-vencimiento-polizas">
                  <SelectValue placeholder="Vencimiento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODAS}>Cualquier vencimiento</SelectItem>
                  <SelectItem value="30">Por vencer en 30 días</SelectItem>
                  <SelectItem value="60">Por vencer en 60 días</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-44">
              <Campo id="filtro-vence-desde-polizas" label="Vence desde">
                {(atributos) => (
                  <Input
                    {...atributos}
                    type="date"
                    value={venceDesde ?? ''}
                    onChange={(evento) => {
                      filtrosUrl.cambiar({
                        venceEnDias: undefined,
                        venceDesde: evento.target.value || undefined,
                      });
                      setPagina(1);
                    }}
                  />
                )}
              </Campo>
            </div>

            <div className="w-full sm:w-44">
              <Campo
                id="filtro-vence-hasta-polizas"
                label="Vence hasta"
                error={rangoVencimientoInvalido ? ERROR_RANGO_VENCIMIENTO : undefined}
              >
                {(atributos) => (
                  <Input
                    {...atributos}
                    type="date"
                    value={venceHasta ?? ''}
                    min={venceDesde}
                    onChange={(evento) => {
                      filtrosUrl.cambiar({
                        venceEnDias: undefined,
                        venceHasta: evento.target.value || undefined,
                      });
                      setPagina(1);
                    }}
                  />
                )}
              </Campo>
            </div>
          </BarraFiltros>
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
              icono={ShieldOff}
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
