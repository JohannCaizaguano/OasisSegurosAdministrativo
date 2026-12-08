import {
  aCentavos,
  aMonto,
  ORDENES_CARTERA,
  VISTAS_CARTERA,
  type FilaCartera,
  type OrdenCartera,
  type VistaCartera,
} from '@oasis/shared';
import {
  CalendarClock,
  CalendarRange,
  CalendarX,
  Download,
  MessageSquare,
  Plus,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { BarraFiltros } from '@/components/BarraFiltros';
import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { FranjaCifras } from '@/components/FranjaCifras';
import { LeyendaEstados } from '@/components/LeyendaEstados';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { Plazo } from '@/components/Plazo';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
import { inicialesDe } from '@/features/clientes/nombre-cliente';
import { useIndicadores } from '@/features/dashboard/hooks';
import { useCatalogoAseguradoras } from '@/features/polizas/hooks';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { cn } from '@/lib/utils';

import { urgenciaAtraso } from '../atraso';
import { GestionCobranzaDialog } from '../components/GestionCobranzaDialog';
import { useCartera, useExportarCarteraCsv } from '../hooks';

type ClaveFiltro =
  'vista' | 'clienteId' | 'aseguradoraId' | 'desde' | 'hasta' | 'orden' | 'pageSize';

const PAGE_SIZE_DEFECTO = 8;
const OPCIONES_PAGE_SIZE = [8, 10, 20, 50] as const;
const ETIQUETAS_ORDEN: Record<OrdenCartera, string> = {
  vencimientoAsc: 'Vencimiento (más próximo)',
  vencimientoDesc: 'Vencimiento (más lejano)',
  montoDesc: 'Mayor monto pendiente',
  atrasoDesc: 'Mayor atraso',
};
const TODAS = 'TODAS';
const FILTROS = ['clienteId', 'aseguradoraId', 'desde', 'hasta'] as const;
const ERROR_RANGO = 'La fecha «hasta» no puede ser anterior a «desde»';

const VISTAS: Record<VistaCartera, { texto: string; vacio: string }> = {
  POR_VENCER: { texto: 'Por vencer', vacio: 'No hay cuotas que venzan en los próximos 7 días' },
  VENCIDAS: { texto: 'Vencidas', vacio: 'No hay cuotas vencidas' },
  TODAS: { texto: 'Todas', vacio: 'No hay cuotas por vencer ni vencidas' },
};

const COLUMNAS: ColumnaLista[] = [
  { clave: 'cuota', encabezado: 'Cuota', alineacion: 'centro', oculta: 'angosta' },
  { clave: 'vencimiento', encabezado: 'Vencimiento', oculta: 'escritorio' },
  { clave: 'pendiente', encabezado: 'Pendiente', alineacion: 'derecha' },
  { clave: 'atraso', encabezado: 'Atraso', alineacion: 'derecha', oculta: 'escritorio' },
  { clave: 'estado', encabezado: 'Estado' },
  {
    clave: 'acciones',
    encabezado: <span className="sr-only">Acciones</span>,
    alineacion: 'derecha',
    oculta: 'medio',
  },
];

/**
 * Días de atraso como ficha de intensidad: aviso hasta 30 días y error después, con una barra que
 * crece con el atraso (tope a los 90). El texto es el dato; la barra solo ordena la mirada.
 */
function DiasAtraso({ dias }: { dias: number }) {
  const urgencia = urgenciaAtraso(dias);
  if (!urgencia) {
    return (
      <span data-testid="dias-atraso" className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Sin atraso</span>
      </span>
    );
  }
  const error = urgencia.tono === 'error';
  return (
    <span
      data-testid="dias-atraso"
      data-tono={urgencia.tono}
      className="ml-auto flex w-16 flex-col items-stretch gap-1 text-right"
    >
      <span
        className={cn(
          'cifra font-semibold whitespace-nowrap',
          error ? 'text-estado-error' : 'text-estado-aviso',
        )}
      >
        {urgencia.texto}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'block h-1 w-full overflow-hidden rounded-full',
          error ? 'bg-estado-error-fondo' : 'bg-estado-aviso-fondo',
        )}
      >
        <span
          className={cn(
            'block h-full origin-left animate-crecer-x rounded-full',
            error ? 'bg-estado-error' : 'bg-estado-aviso',
          )}
          style={{ width: `${Math.max(urgencia.intensidad * 100, 8)}%` } as CSSProperties}
        />
      </span>
    </span>
  );
}

/** D11: una parcial vencida sigue VENCIDA; el abono se dice junto a la insignia. */
function EstadoCuota({ fila }: { fila: FilaCartera }) {
  const abonado = aCentavos(fila.valor) - aCentavos(fila.pendiente);
  return (
    <span className="flex flex-col items-start gap-1">
      <EstadoInsignia dominio="cuota" estado={fila.estado} />
      {fila.estado === 'VENCIDA' && abonado > 0 ? (
        <span className="hidden pl-1 text-caption whitespace-nowrap text-muted-foreground riel:block">
          Abonado <span className="cifra">{formatearMoneda(aMonto(abonado))}</span>
        </span>
      ) : null}
    </span>
  );
}

/** HU-38 (D16): cuotas que vencen en los próximos 7 días y cuotas vencidas. */
export function CarteraPage() {
  const filtros = useFiltrosEnUrl<ClaveFiltro>();
  const parametroVista = filtros.leer('vista');
  const vista: VistaCartera = VISTAS_CARTERA.find((v) => v === parametroVista) ?? 'TODAS';
  const desde = filtros.leer('desde');
  const hasta = filtros.leer('hasta');
  const rangoInvalido = !!desde && !!hasta && desde > hasta;
  const aseguradoraId = filtros.leer('aseguradoraId');
  const clienteId = filtros.leer('clienteId');
  const parametroOrden = filtros.leer('orden');
  const orden: OrdenCartera | undefined = ORDENES_CARTERA.find((o) => o === parametroOrden);
  const parametroPageSize = Number(filtros.leer('pageSize'));
  const pageSize = OPCIONES_PAGE_SIZE.find((n) => n === parametroPageSize) ?? PAGE_SIZE_DEFECTO;
  const [pagina, setPagina] = useState(1);
  const [generacion, setGeneracion] = useState(0);
  const [seguimientoDe, setSeguimientoDe] = useState<FilaCartera | null>(null);

  const aseguradoras = useCatalogoAseguradoras();
  const exportarCsv = useExportarCarteraCsv();
  const consulta = useCartera({
    page: pagina,
    pageSize,
    vista,
    orden,
    clienteId,
    aseguradoraId,
    desde,
    hasta: rangoInvalido ? undefined : hasta,
  });

  // Las cifras cuentan lo mismo que la lista, sin la vista activa (D2).
  const filtrosConteo = {
    page: 1,
    pageSize: 1,
    clienteId,
    aseguradoraId,
    desde,
    hasta: rangoInvalido ? undefined : hasta,
  };
  const porVencer = useCartera({ ...filtrosConteo, vista: 'POR_VENCER' });
  const vencidas = useCartera({ ...filtrosConteo, vista: 'VENCIDAS' });
  const todas = useCartera({ ...filtrosConteo, vista: 'TODAS' });

  // Montos de toda la cartera (HU-30): `GET /cuotas` pagina y no suma.
  const carteraTotal = useIndicadores().data?.cartera;

  const meta = consulta.data?.meta;
  const filasCartera = consulta.data?.data ?? [];
  const filtrosActivos = FILTROS.some((clave) => filtros.leer(clave));

  const filas: FilaLista[] = filasCartera.map((fila) => ({
    id: fila.cuotaId,
    resumen: (
      <div className="flex flex-col gap-0.5">
        <span className="cifra text-label font-semibold whitespace-nowrap text-foreground">
          {formatearFecha(fila.fechaVencimiento)}
        </span>
        {fila.diasAtraso > 0 ? (
          <span
            className={cn(
              'cifra whitespace-nowrap',
              fila.diasAtraso > 30 ? 'text-estado-error' : 'text-estado-aviso',
            )}
          >
            Atraso {fila.diasAtraso === 1 ? '1 día' : `${fila.diasAtraso} días`}
          </span>
        ) : null}
      </div>
    ),
    identidad: {
      titulo: fila.cliente.nombre,
      apoyoTexto: `${fila.poliza.numero} · ${fila.poliza.ramo} · ${fila.poliza.aseguradora}`,
      apoyo: (
        <span className="flex min-w-0 items-center gap-1.5">
          <Link
            viewTransition
            to={`/polizas/${fila.poliza.id}`}
            className="cifra shrink-0 text-link underline underline-offset-3"
          >
            {fila.poliza.numero}
          </Link>
          <span aria-hidden="true">·</span>
          <RamoEtiqueta
            codigo={fila.poliza.ramoCodigo}
            nombre={fila.poliza.ramo}
            className="shrink-0 gap-1"
          />
          <span aria-hidden="true">·</span>
          <span className="min-w-0 truncate">{fila.poliza.aseguradora}</span>
        </span>
      ),
      avatar: { texto: inicialesDe(fila.cliente.nombre) },
    },
    celdas: [
      <span className="cifra">{fila.numero}</span>,
      <div className="flex flex-col gap-0.5">
        <span className="cifra text-caption whitespace-nowrap">
          {formatearFecha(fila.fechaVencimiento)}
        </span>
        <Plazo fecha={fila.fechaVencimiento} />
      </div>,
      <span className="flex flex-col items-end gap-0.5 whitespace-nowrap">
        <span className="cifra font-semibold">{formatearMoneda(fila.pendiente)}</span>
        {fila.pendiente !== fila.valor ? (
          <span className="cifra hidden text-caption text-muted-foreground riel:inline">
            de {formatearMoneda(fila.valor)}
          </span>
        ) : null}
      </span>,
      <DiasAtraso dias={fila.diasAtraso} />,
      <EstadoCuota fila={fila} />,
      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Seguimiento de cobranza cuota ${fila.numero} de ${fila.cliente.nombre}`}
          onClick={() => setSeguimientoDe(fila)}
        >
          <MessageSquare aria-hidden="true" />
          Seguimiento
        </Button>
        <Button asChild size="sm" variant="quiet" className="group/registrar">
          <Link
            viewTransition
            to={`/pagos?nuevo=1&polizaId=${fila.poliza.id}`}
            aria-label={`Registrar pago de la cuota ${fila.numero} de ${fila.cliente.nombre}`}
          >
            <Plus
              aria-hidden="true"
              className="transition-transform duration-150 group-hover/registrar:rotate-90 [tr:hover_&]:rotate-90"
            />
            Registrar pago
          </Link>
        </Button>
      </div>,
    ],
  }));

  function filtrar(cambios: Partial<Record<ClaveFiltro, string | undefined>>) {
    filtros.cambiar(cambios);
    setPagina(1);
  }

  function cambiarCifra(clave: string | null) {
    const siguiente = VISTAS_CARTERA.find((valor) => valor === clave) ?? 'TODAS';
    filtrar({ vista: siguiente === 'TODAS' ? undefined : siguiente });
  }

  function limpiarFiltros() {
    filtros.cambiar(Object.fromEntries(FILTROS.map((clave) => [clave, undefined])));
    setPagina(1);
    setGeneracion((valor) => valor + 1);
  }

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Cartera"
        icono={CalendarClock}
        descripcion="Cuotas que vencen en los próximos 7 días y cuotas vencidas, para gestionar el cobro."
        meta={
          carteraTotal ? (
            <span data-testid="total-cartera">
              {formatearMoneda(carteraTotal.vencida)} vencido ·{' '}
              {formatearMoneda(carteraTotal.porVencer)} vence esta semana
            </span>
          ) : undefined
        }
      >
        <Button
          type="button"
          variant="secondary"
          disabled={exportarCsv.isPending}
          onClick={() =>
            exportarCsv.mutate({
              vista,
              orden,
              clienteId,
              aseguradoraId,
              desde,
              hasta: rangoInvalido ? undefined : hasta,
            })
          }
        >
          <Download aria-hidden="true" />
          {exportarCsv.isPending ? 'Exportando…' : 'Exportar CSV'}
        </Button>
      </Encabezado>

      <FranjaCifras
        nombre="Vista de la cartera"
        cifras={[
          {
            clave: 'POR_VENCER',
            etiqueta: VISTAS.POR_VENCER.texto,
            valor: porVencer.data?.meta.total ?? 0,
            icono: CalendarClock,
          },
          {
            clave: 'VENCIDAS',
            etiqueta: VISTAS.VENCIDAS.texto,
            valor: vencidas.data?.meta.total ?? 0,
            icono: CalendarX,
            atencion: true,
          },
          {
            clave: 'TODAS',
            etiqueta: VISTAS.TODAS.texto,
            valor: todas.data?.meta.total ?? 0,
            icono: CalendarRange,
            detalle: 'Cuotas pendientes de cobro',
            proporcion: todas.data?.meta.total ? 1 : 0,
          },
        ]}
        total={todas.data?.meta.total}
        activa={vista}
        alCambiar={cambiarCifra}
      />

      <LeyendaEstados dominio="cuota" />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <BarraFiltros
            conteo={
              <p className="text-label font-semibold" data-testid="conteo-cartera">
                {meta ? `${meta.total} cuotas` : 'Cuotas'}
              </p>
            }
            activos={FILTROS.filter((clave) => filtros.leer(clave)).length}
            hayFiltros={filtrosActivos}
            resultados={meta?.total}
            alLimpiar={limpiarFiltros}
          >
            <div className="grid w-full gap-2 sm:w-64">
              <Label htmlFor="filtro-cliente-cartera">Cliente</Label>
              <SelectorCliente
                key={`cliente-${generacion}`}
                id="filtro-cliente-cartera"
                valorInicial={clienteId}
                onChange={(id) => filtrar({ clienteId: id })}
              />
            </div>
            <div className="grid w-full gap-2 sm:w-56">
              <Label htmlFor="filtro-aseguradora-cartera">Aseguradora</Label>
              <Select
                value={aseguradoraId ?? TODAS}
                onValueChange={(valor) =>
                  filtrar({ aseguradoraId: valor === TODAS ? undefined : valor })
                }
              >
                <SelectTrigger id="filtro-aseguradora-cartera">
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
            <div className="w-full sm:w-44">
              <Campo id="filtro-desde-cartera" label="Vence desde">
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
                id="filtro-hasta-cartera"
                label="Vence hasta"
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
            <div className="grid w-full gap-2 sm:w-52">
              <Label htmlFor="filtro-orden-cartera">Ordenar por</Label>
              <Select
                value={orden ?? 'vencimientoAsc'}
                onValueChange={(valor) => filtrar({ orden: valor as OrdenCartera })}
              >
                <SelectTrigger id="filtro-orden-cartera">
                  <SelectValue placeholder="Orden" />
                </SelectTrigger>
                <SelectContent>
                  {ORDENES_CARTERA.map((opcion) => (
                    <SelectItem key={opcion} value={opcion}>
                      {ETIQUETAS_ORDEN[opcion]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid w-full gap-2 sm:w-36">
              <Label htmlFor="filtro-filas-cartera">Filas por página</Label>
              <Select
                value={String(pageSize)}
                onValueChange={(valor) => filtrar({ pageSize: valor })}
              >
                <SelectTrigger id="filtro-filas-cartera">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPCIONES_PAGE_SIZE.map((cantidad) => (
                    <SelectItem key={cantidad} value={String(cantidad)}>
                      {cantidad} filas
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </BarraFiltros>
        </CardHeader>
        <CardContent>
          {consulta.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : filas.length > 0 ? (
            <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Cartera" />
          ) : (
            <AvisoVacio
              descripcion={
                filtrosActivos
                  ? 'Pruebe con otros filtros o quítelos.'
                  : 'Las cuotas pagadas no aparecen en la cartera.'
              }
              accion={
                filtrosActivos ? (
                  <Button type="button" variant="secondary" size="sm" onClick={limpiarFiltros}>
                    Quitar filtros
                  </Button>
                ) : undefined
              }
            >
              {VISTAS[vista].vacio}
            </AvisoVacio>
          )}
        </CardContent>
      </Card>

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={meta.page}
          pageSize={pageSize}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}

      {seguimientoDe ? (
        <GestionCobranzaDialog
          key={seguimientoDe.cuotaId}
          fila={seguimientoDe}
          abierto
          alCambiarAbierto={(abierto) => !abierto && setSeguimientoDe(null)}
        />
      ) : null}
    </div>
  );
}
