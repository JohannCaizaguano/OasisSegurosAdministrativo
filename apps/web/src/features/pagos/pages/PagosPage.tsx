import type { EstadoPago, Pago } from '@oasis/shared';
import { ESTADOS_PAGO, ETIQUETAS_METODO_PAGO } from '@oasis/shared';
import { MoreHorizontal, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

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
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';

import { DetallePagoSheet } from '../components/DetallePagoSheet';
import { FormularioPago } from '../components/FormularioPago';
import { SelectorPoliza } from '../components/SelectorPoliza';
import { RechazarPagoDialog } from '../components/RechazarPagoDialog';
import { ValidarPagoDialog } from '../components/ValidarPagoDialog';
import { usePagos, useRechazarPago, useValidarPago } from '../hooks';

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
  const [registrando, setRegistrando] = useState(false);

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

  const enCurso = validar.isPending || rechazar.isPending;
  const meta = consulta.data?.meta;
  const pagos = consulta.data?.data ?? [];

  const filas: FilaLista[] = pagos.map((pago) => ({
    id: pago.id,
    identidad: {
      // ponytail: `GET /pagos` no devuelve el cliente; la identidad es la póliza y el avatar
      // con iniciales del cliente espera a que el API lo exponga (fuera de esta frontera).
      titulo: (
        <Link
          to={`/polizas/${pago.polizaId}`}
          className="cifra text-link underline underline-offset-3"
        >
          {pago.numeroPoliza ?? '—'}
        </Link>
      ),
      tituloTexto: pago.numeroPoliza ?? '—',
      // El monto pierde su columna en el teléfono: va en el apoyo para no perderlo.
      apoyo: (
        <>
          {formatearFecha(pago.fechaPago)}
          <span className="hidden riel:inline">
            {' · '}
            {pago.referencia ?? 'Sin referencia'}
          </span>
          <span className="riel:hidden"> · {formatearMoneda(pago.monto)}</span>
        </>
      ),
    },
    celdas: [
      pago.referencia ?? '—',
      ETIQUETAS_METODO_PAGO[pago.metodo],
      <span className="cifra font-semibold whitespace-nowrap">{formatearMoneda(pago.monto)}</span>,
      <EstadoInsignia dominio="pago" estado={pago.estado} />,
      <>
        <div className="hidden items-center justify-end gap-1.5 whitespace-nowrap riel:flex">
          <Button
            type="button"
            size="sm"
            variant="quiet"
            aria-label={`Ver detalle del pago ${pago.referencia ?? formatearFecha(pago.fechaPago)}`}
            onClick={() => setDetalleDe(pago.id)}
          >
            Revisar
          </Button>
          {pago.estado === 'REGISTRADO' ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="quiet"
                data-testid={`boton-validar-${pago.id}`}
                disabled={enCurso}
                onClick={() => setPendiente({ pago, accion: 'validar' })}
              >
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
                Rechazar
              </Button>
            </>
          ) : (
            <span className="text-caption text-muted-foreground">
              {formatearFecha(pago.validadoEn ?? pago.rechazadoEn)}
            </span>
          )}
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
        descripcion="Registre los pagos notificados y valídelos para emitir su recibo."
      >
        <Button data-testid="boton-nuevo-pago" onClick={() => setRegistrando(true)}>
          <Plus aria-hidden="true" />
          Registrar pago
        </Button>
      </Encabezado>

      <FranjaCifras
        cifras={[
          {
            clave: 'REGISTRADO',
            etiqueta: 'Por validar',
            valor: porValidar.data?.meta.total ?? 0,
            noche: true,
          },
          { clave: 'VALIDADO', etiqueta: 'Validados', valor: validados.data?.meta.total ?? 0 },
          { clave: 'RECHAZADO', etiqueta: 'Rechazados', valor: rechazados.data?.meta.total ?? 0 },
        ]}
        activa={estado === 'TODOS' ? null : estado}
        alCambiar={cambiarCifra}
      />

      <div className="flex flex-wrap items-start gap-3">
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
        {filtros.hayFiltros ? (
          <Button
            type="button"
            variant="quiet"
            className="self-end sm:mt-[30px] sm:self-start"
            onClick={limpiarFiltros}
          >
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      <LeyendaEstados dominio="pago" />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <p className="text-label font-semibold" data-testid="conteo-pagos">
            {meta ? `${meta.total} pagos` : 'Pagos'}
          </p>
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
        <Link className="font-semibold text-link underline" to="/recibos">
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
          {registrando && <FormularioPago alGuardar={() => setRegistrando(false)} />}
        </DialogContent>
      </Dialog>

      <DetallePagoSheet pagoId={detalleDe} alCerrar={() => setDetalleDe(null)} />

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
