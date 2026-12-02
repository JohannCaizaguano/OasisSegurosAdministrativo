import type { EstadoPago, Pago } from '@oasis/shared';
import { ESTADOS_PAGO, ETIQUETAS_METODO_PAGO } from '@oasis/shared';
import {
  Check,
  CircleCheck,
  CircleX,
  Clock,
  FileText,
  MoreHorizontal,
  Plus,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { BarraFiltros } from '@/components/BarraFiltros';
import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { FranjaCifras } from '@/components/FranjaCifras';
import { LeyendaEstados } from '@/components/LeyendaEstados';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { Encabezado } from '@/components/layout/Encabezado';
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
import { useIndicadores } from '@/features/dashboard/hooks';
import { formatearFecha, formatearMoneda, formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { useAbiertoDesdeUrl } from '@/lib/use-abierto-desde-url';

import { DetallePagoSheet } from '../components/DetallePagoSheet';
import { FormularioPago } from '../components/FormularioPago';
import { SelectorPoliza } from '../components/SelectorPoliza';
import { RechazarPagoDialog } from '../components/RechazarPagoDialog';
import { ValidarPagoDialog } from '../components/ValidarPagoDialog';
import { esperaDesde } from '../espera';
import { usePagos, useRechazarPago, useValidarPago } from '../hooks';
import { ICONOS_METODO } from '../metodos';

type AccionPago = 'validar' | 'rechazar';

const PAGE_SIZE = 8;

const ESTADOS: Array<{ valor: EstadoPago | 'TODOS'; texto: string }> = [
  { valor: 'TODOS', texto: 'Todos los estados' },
  { valor: 'REGISTRADO', texto: 'Registrados' },
  { valor: 'VALIDADO', texto: 'Validados' },
  { valor: 'RECHAZADO', texto: 'Rechazados' },
];

const COLUMNAS: ColumnaLista[] = [
  { clave: 'referencia', encabezado: 'Referencia', oculta: 'medio' },
  { clave: 'metodo', encabezado: 'Método', oculta: 'angosta' },
  { clave: 'monto', encabezado: 'Monto', alineacion: 'derecha', oculta: 'escritorio' },
  { clave: 'estado', encabezado: 'Estado' },
  { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
];

type ClaveFiltro = 'estado' | 'desde' | 'hasta' | 'polizaId' | 'clienteId';

const ERROR_RANGO = 'La fecha «hasta» no puede ser anterior a «desde»';

/** Método con su icono en una casilla: se reconoce de un vistazo al recorrer la lista. */
function Metodo({ metodo }: { metodo: Pago['metodo'] }) {
  const Icono = ICONOS_METODO[metodo];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary text-foreground">
        <Icono aria-hidden="true" className="size-4" />
      </span>
      {ETIQUETAS_METODO_PAGO[metodo]}
    </span>
  );
}

/** El estado y, debajo, cuánto lleva esperando (por validar) o cuándo se resolvió. */
function EstadoPagoCelda({ pago, ahora }: { pago: Pago; ahora: Date }) {
  if (pago.estado !== 'REGISTRADO') {
    return (
      <span className="flex flex-col items-start gap-1">
        <EstadoInsignia dominio="pago" estado={pago.estado} />
        <span className="cifra text-caption whitespace-nowrap text-muted-foreground">
          el {formatearSoloFecha(pago.validadoEn ?? pago.rechazadoEn)}
        </span>
      </span>
    );
  }
  const espera = esperaDesde(pago.createdAt, ahora);
  const Icono = espera.demorado ? TriangleAlert : Clock;
  return (
    <span className="flex flex-col items-start gap-1">
      <EstadoInsignia dominio="pago" estado={pago.estado} />
      <span
        data-testid="espera-pago"
        data-demorado={espera.demorado ? 'true' : undefined}
        className={cn(
          'inline-flex items-center gap-1 text-caption whitespace-nowrap',
          espera.demorado ? 'font-semibold text-estado-aviso' : 'text-muted-foreground',
        )}
      >
        <Icono aria-hidden="true" className="size-[13px] shrink-0" />
        {espera.texto}
      </span>
    </span>
  );
}

export function PagosPage() {
  const filtros = useFiltrosEnUrl<ClaveFiltro>();
  const parametro = filtros.leer('estado');
  const estado: EstadoPago | 'TODOS' = ESTADOS_PAGO.find((e) => e === parametro) ?? 'TODOS';
  const desde = filtros.leer('desde');
  const hasta = filtros.leer('hasta');
  const polizaId = filtros.leer('polizaId');
  const clienteId = filtros.leer('clienteId');
  const rangoInvalido = !!desde && !!hasta && desde > hasta;
  const [pagina, setPagina] = useState(1);
  // Los combobox son no controlados: se remontan para vaciarlos al limpiar los filtros.
  const [generacion, setGeneracion] = useState(0);
  const [pendiente, setPendiente] = useState<{ pago: Pago; accion: AccionPago } | null>(null);
  const [detalleDe, setDetalleDe] = useState<string | null>(null);
  const [registrando, setRegistrando] = useAbiertoDesdeUrl();

  const validar = useValidarPago();
  const rechazar = useRechazarPago();

  const consulta = usePagos({
    page: pagina,
    pageSize: PAGE_SIZE,
    estado: estado === 'TODOS' ? undefined : estado,
    desde,
    hasta: rangoInvalido ? undefined : hasta,
    polizaId,
    clienteId,
  });

  // Las cifras cuentan lo mismo que la lista, sin la cifra de estado activa (D2).
  const filtrosConteo = {
    page: 1,
    pageSize: 1,
    desde,
    hasta: rangoInvalido ? undefined : hasta,
    polizaId,
    clienteId,
  };
  const porValidar = usePagos({ ...filtrosConteo, estado: 'REGISTRADO' });
  const validados = usePagos({ ...filtrosConteo, estado: 'VALIDADO' });
  const rechazados = usePagos({ ...filtrosConteo, estado: 'RECHAZADO' });

  // Monto por validar de toda la cartera (HU-30): `GET /pagos` solo cuenta, no suma.
  const indicadores = useIndicadores();
  const resumenPorValidar = indicadores.data?.porValidar;
  const masAntiguo = resumenPorValidar?.antiguos[0];

  const enCurso = validar.isPending || rechazar.isPending;
  const meta = consulta.data?.meta;
  const pagos = consulta.data?.data ?? [];

  const ahora = new Date();
  const filas: FilaLista[] = pagos.map((pago) => ({
    id: pago.id,
    identidad: {
      // ponytail: `GET /pagos` no devuelve el cliente; la identidad es la póliza y el nombre del
      // cliente aparece en el detalle y en la mesa de validación (consultan la póliza).
      // El número abre el detalle del pago, no la póliza: se revisa el pago sin salir de la lista.
      titulo: (
        <button
          type="button"
          aria-label={`Ver detalle del pago ${pago.referencia ?? formatearFecha(pago.fechaPago)}`}
          onClick={() => setDetalleDe(pago.id)}
          className="cifra rounded-sm text-left text-link underline underline-offset-3 transition-[text-decoration-thickness] hover:decoration-2"
        >
          {pago.numeroPoliza ?? '—'}
        </button>
      ),
      tituloTexto: pago.numeroPoliza ?? '—',
      apoyo: (
        <>
          Pagado el <span className="cifra">{formatearFecha(pago.fechaPago)}</span>
          <span className="riel:hidden"> · {pago.referencia ?? 'Sin referencia'}</span>
        </>
      ),
      apoyoTexto: `Pagado el ${formatearFecha(pago.fechaPago)} · ${pago.referencia ?? 'Sin referencia'}`,
      avatar: { icono: FileText },
    },
    alPulsar: () => setDetalleDe(pago.id),
    resumen: (
      <span className="cifra block truncate text-title font-bold text-foreground">
        {formatearMoneda(pago.monto)}
      </span>
    ),
    celdas: [
      <span
        className="block max-w-[18ch] truncate font-mono text-caption text-muted-foreground tabular-nums"
        title={pago.referencia ?? undefined}
      >
        {pago.referencia ?? '—'}
      </span>,
      <Metodo metodo={pago.metodo} />,
      <span className="cifra text-title font-bold whitespace-nowrap">
        {formatearMoneda(pago.monto)}
      </span>,
      <EstadoPagoCelda pago={pago} ahora={ahora} />,
      <>
        <div className="hidden items-center justify-end gap-1.5 whitespace-nowrap riel:flex">
          {pago.estado === 'REGISTRADO' ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                data-testid={`boton-validar-${pago.id}`}
                disabled={enCurso}
                onClick={() => setPendiente({ pago, accion: 'validar' })}
              >
                <Check aria-hidden="true" className="text-estado-exito" />
                Validar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger-outline"
                data-testid={`boton-rechazar-${pago.id}`}
                disabled={enCurso}
                onClick={() => setPendiente({ pago, accion: 'rechazar' })}
              >
                <X aria-hidden="true" />
                Rechazar
              </Button>
            </>
          ) : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="quiet"
              className="riel:hidden"
              aria-label={`Acciones del pago ${pago.referencia ?? formatearFecha(pago.fechaPago)}`}
              data-testid={`menu-acciones-pago-${pago.id}`}
            >
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setDetalleDe(pago.id)}>Revisar</DropdownMenuItem>
            {pago.estado === 'REGISTRADO' ? (
              <>
                <DropdownMenuItem
                  disabled={enCurso}
                  data-testid={`menu-validar-${pago.id}`}
                  onSelect={() => setPendiente({ pago, accion: 'validar' })}
                >
                  Validar
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={enCurso}
                  data-testid={`menu-rechazar-${pago.id}`}
                  className="text-destructive"
                  onSelect={() => setPendiente({ pago, accion: 'rechazar' })}
                >
                  Rechazar
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </>,
    ],
  }));

  function filtrar(cambios: Partial<Record<ClaveFiltro, string | undefined>>) {
    filtros.cambiar(cambios);
    setPagina(1);
  }

  function cambiarEstado(valor: EstadoPago | 'TODOS') {
    filtrar({ estado: valor === 'TODOS' ? undefined : valor });
  }

  function cambiarCifra(clave: string | null) {
    const siguiente = ESTADOS_PAGO.find((valor) => valor === clave);
    filtrar({ estado: siguiente });
  }

  function limpiarFiltros() {
    filtros.limpiar();
    setPagina(1);
    setGeneracion((valor) => valor + 1);
  }

  function cerrarDialogo() {
    if (!enCurso) {
      setPendiente(null);
    }
  }

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Pagos"
        icono={FileText}
        descripcion="Registre los pagos notificados y valídelos para emitir su recibo."
        meta={
          resumenPorValidar && resumenPorValidar.total > 0 ? (
            <span data-testid="resumen-por-validar">
              {formatearMoneda(resumenPorValidar.monto)} por validar en {resumenPorValidar.total}{' '}
              {resumenPorValidar.total === 1 ? 'pago' : 'pagos'}
              {masAntiguo && masAntiguo.diasEspera > 0
                ? ` · el más antiguo espera ${masAntiguo.diasEspera} ${masAntiguo.diasEspera === 1 ? 'día' : 'días'}`
                : ''}
            </span>
          ) : undefined
        }
      >
        <Button data-testid="boton-nuevo-pago" onClick={() => setRegistrando(true)}>
          <Plus aria-hidden="true" />
          Registrar pago
        </Button>
      </Encabezado>

      <FranjaCifras
        nombre="Filtrar pagos por estado"
        cifras={[
          {
            clave: 'REGISTRADO',
            etiqueta: 'Por validar',
            valor: porValidar.data?.meta.total ?? 0,
            icono: Clock,
            atencion: true,
          },
          {
            clave: 'VALIDADO',
            etiqueta: 'Validados',
            valor: validados.data?.meta.total ?? 0,
            icono: CircleCheck,
          },
          {
            clave: 'RECHAZADO',
            etiqueta: 'Rechazados',
            valor: rechazados.data?.meta.total ?? 0,
            icono: CircleX,
          },
        ]}
        total={
          (porValidar.data?.meta.total ?? 0) +
          (validados.data?.meta.total ?? 0) +
          (rechazados.data?.meta.total ?? 0)
        }
        activa={estado === 'TODOS' ? null : estado}
        alCambiar={cambiarCifra}
      />

      <LeyendaEstados dominio="pago" />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <BarraFiltros
            conteo={
              <p className="text-label font-semibold" data-testid="conteo-pagos">
                {meta ? `${meta.total} pagos` : 'Pagos'}
              </p>
            }
            activos={[estado !== 'TODOS', desde, hasta, polizaId, clienteId].filter(Boolean).length}
            hayFiltros={filtros.hayFiltros}
            resultados={meta?.total}
            alLimpiar={limpiarFiltros}
          >
            <div className="grid w-full gap-2 sm:w-52">
              <Label htmlFor="filtro-estado-pagos">Filtrar por estado</Label>
              <Select
                value={estado}
                onValueChange={(valor) => cambiarEstado(valor as EstadoPago | 'TODOS')}
              >
                <SelectTrigger id="filtro-estado-pagos" data-testid="filtro-estado-pagos">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS.map((opcion) => (
                    <SelectItem key={opcion.valor} value={opcion.valor}>
                      {opcion.texto}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-44">
              <Campo id="filtro-desde-pagos" label="Desde">
                {(atributos) => (
                  <Input
                    {...atributos}
                    type="date"
                    value={desde ?? ''}
                    onChange={(evento) => filtrar({ desde: evento.target.value })}
                  />
                )}
              </Campo>
            </div>
            <div className="w-full sm:w-44">
              <Campo
                id="filtro-hasta-pagos"
                label="Hasta"
                error={rangoInvalido ? ERROR_RANGO : undefined}
              >
                {(atributos) => (
                  <Input
                    {...atributos}
                    type="date"
                    value={hasta ?? ''}
                    min={desde}
                    onChange={(evento) => filtrar({ hasta: evento.target.value })}
                  />
                )}
              </Campo>
            </div>
            <div className="grid w-full gap-2 sm:w-60">
              <Label htmlFor="filtro-poliza-pagos">Póliza</Label>
              <SelectorPoliza
                key={`poliza-${generacion}`}
                id="filtro-poliza-pagos"
                soloVigentes={false}
                valorInicial={polizaId}
                onChange={(id) => filtrar({ polizaId: id })}
              />
            </div>
            <div className="grid w-full gap-2 sm:w-64">
              <Label htmlFor="filtro-cliente-pagos">Cliente</Label>
              <SelectorCliente
                key={`cliente-${generacion}`}
                id="filtro-cliente-pagos"
                valorInicial={clienteId}
                onChange={(id) => filtrar({ clienteId: id })}
              />
            </div>
          </BarraFiltros>
        </CardHeader>
        <CardContent>
          {consulta.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : filas.length > 0 ? (
            <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Pagos" />
          ) : !filtros.hayFiltros ? (
            <AvisoVacio descripcion="Use «Registrar pago» para registrar el primero.">
              Sin pagos registrados
            </AvisoVacio>
          ) : (
            <AvisoVacio
              descripcion="Pruebe con otros filtros o quítelos."
              accion={
                <Button type="button" variant="secondary" size="sm" onClick={limpiarFiltros}>
                  Quitar filtro
                </Button>
              }
            >
              No hay pagos con este filtro
            </AvisoVacio>
          )}
        </CardContent>
      </Card>

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={meta.page}
          pageSize={PAGE_SIZE}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}

      <p className="text-muted-foreground">
        ¿Necesita ver un recibo?{' '}
        <Link viewTransition className="font-semibold text-link underline" to="/recibos">
          Ir a Recibos
        </Link>
      </p>

      <Dialog open={registrando} onOpenChange={setRegistrando}>
        <DialogContent
          onEscapeKeyDown={(evento) => {
            // Escape cierra primero la lista abierta del combobox de pólizas, no el diálogo.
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
            <DialogTitle>Registrar pago</DialogTitle>
            <DialogDescription>
              El pago queda por validar. La póliza debe estar vigente y el monto no puede superar su
              saldo pendiente.
            </DialogDescription>
          </DialogHeader>
          {registrando && (
            <FormularioPago polizaId={polizaId} alGuardar={() => setRegistrando(false)} />
          )}
        </DialogContent>
      </Dialog>

      <DetallePagoSheet
        pagoId={detalleDe}
        alCerrar={() => setDetalleDe(null)}
        enCurso={enCurso}
        alDecidir={(pago, accion) => {
          setDetalleDe(null);
          setPendiente({ pago, accion });
        }}
      />

      {pendiente?.accion === 'validar' && (
        <ValidarPagoDialog
          key={pendiente.pago.id}
          pago={pendiente.pago}
          abierto
          enCurso={enCurso}
          alCambiarAbierto={(abierto) => !abierto && cerrarDialogo()}
          alConfirmar={({ nota }) =>
            validar.mutate(
              { id: pendiente.pago.id, entrada: { confirmado: true, nota } },
              { onSettled: () => setPendiente(null) },
            )
          }
        />
      )}
      {pendiente?.accion === 'rechazar' && (
        <RechazarPagoDialog
          key={pendiente.pago.id}
          pago={pendiente.pago}
          abierto
          enCurso={enCurso}
          alCambiarAbierto={(abierto) => !abierto && cerrarDialogo()}
          alConfirmar={({ motivo }) =>
            rechazar.mutate(
              { id: pendiente.pago.id, entrada: { confirmado: true, motivo } },
              { onSettled: () => setPendiente(null) },
            )
          }
        />
      )}
    </div>
  );
}
