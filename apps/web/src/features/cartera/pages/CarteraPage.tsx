import {
  aCentavos,
  aMonto,
  VISTAS_CARTERA,
  type FilaCartera,
  type VistaCartera,
} from '@oasis/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';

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
import { useCatalogoAseguradoras } from '@/features/polizas/hooks';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';

import { useCartera } from '../hooks';

type ClaveFiltro = 'vista' | 'clienteId' | 'aseguradoraId' | 'desde' | 'hasta';

const PAGE_SIZE = 8;
const TODAS = 'TODAS';
const FILTROS = ['clienteId', 'aseguradoraId', 'desde', 'hasta'] as const;
const ERROR_RANGO = 'La fecha «hasta» no puede ser anterior a «desde»';

const VISTAS: Record<VistaCartera, { texto: string; vacio: string }> = {
  POR_VENCER: { texto: 'Por vencer', vacio: 'No hay cuotas que venzan en los próximos 7 días' },
  VENCIDAS: { texto: 'Vencidas', vacio: 'No hay cuotas vencidas' },
  TODAS: { texto: 'Todas', vacio: 'No hay cuotas por vencer ni vencidas' },
};

const COLUMNAS: ColumnaLista[] = [
  { clave: 'cuota', encabezado: 'Cuota', oculta: 'angosta' },
  { clave: 'valor', encabezado: 'Valor', alineacion: 'derecha', oculta: 'medio' },
  { clave: 'vencimiento', encabezado: 'Vencimiento', oculta: 'escritorio' },
  { clave: 'pendiente', encabezado: 'Pendiente', alineacion: 'derecha' },
  { clave: 'atraso', encabezado: 'Atraso', alineacion: 'derecha', oculta: 'escritorio' },
  { clave: 'estado', encabezado: 'Estado' },
];

/** Días de atraso en cifra tabular: cualquier atraso va en el tono de error (DESIGN.md). */
function DiasAtraso({ dias }: { dias: number }) {
  if (dias === 0) {
    return (
      <span data-testid="dias-atraso" className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Sin atraso</span>
      </span>
    );
  }
  return (
    <span
      data-testid="dias-atraso"
      data-tono="error"
      className="cifra font-semibold whitespace-nowrap text-estado-error"
    >
      {dias === 1 ? '1 día' : `${dias} días`}
    </span>
  );
}

/** D11: una parcial vencida sigue VENCIDA; el abono se dice junto a la insignia. */
function EstadoCuota({ fila }: { fila: FilaCartera }) {
  const abonado = aCentavos(fila.valor) - aCentavos(fila.pendiente);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <EstadoInsignia dominio="cuota" estado={fila.estado} />
      {fila.estado === 'VENCIDA' && abonado > 0 ? (
        <span className="text-caption whitespace-nowrap text-muted-foreground">
          · abonado <span className="cifra">{formatearMoneda(aMonto(abonado))}</span>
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
  const [pagina, setPagina] = useState(1);
  const [generacion, setGeneracion] = useState(0);

  const aseguradoras = useCatalogoAseguradoras();
  const consulta = useCartera({
    page: pagina,
    pageSize: PAGE_SIZE,
    vista,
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

  const meta = consulta.data?.meta;
  const filasCartera = consulta.data?.data ?? [];
  const filtrosActivos = FILTROS.some((clave) => filtros.leer(clave));

  const filas: FilaLista[] = filasCartera.map((fila) => ({
    id: fila.cuotaId,
    identidad: {
      titulo: fila.cliente.nombre,
      apoyoTexto: `${fila.poliza.numero} · ${fila.poliza.ramo} · ${fila.poliza.aseguradora}`,
      apoyo: (
        <>
          <Link
            to={`/polizas/${fila.poliza.id}`}
            className="cifra text-link underline underline-offset-3"
          >
            {fila.poliza.numero}
          </Link>{' '}
          · <RamoEtiqueta codigo={fila.poliza.ramoCodigo} nombre={fila.poliza.ramo} /> ·{' '}
          {fila.poliza.aseguradora}
        </>
      ),
      avatar: { texto: inicialesDe(fila.cliente.nombre), forma: 'cuadrado' },
    },
    celdas: [
      <span className="cifra">{fila.numero}</span>,
      <span className="cifra whitespace-nowrap">{formatearMoneda(fila.valor)}</span>,
      <div className="flex flex-col gap-0.5">
        <span className="cifra text-caption whitespace-nowrap">
          {formatearFecha(fila.fechaVencimiento)}
        </span>
        <Plazo fecha={fila.fechaVencimiento} />
      </div>,
      <span className="cifra font-semibold whitespace-nowrap">
        {formatearMoneda(fila.pendiente)}
      </span>,
      <DiasAtraso dias={fila.diasAtraso} />,
      <EstadoCuota fila={fila} />,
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
        descripcion="Cuotas que vencen en los próximos 7 días y cuotas vencidas, para gestionar el cobro."
      />

      <FranjaCifras
        cifras={[
          {
            clave: 'POR_VENCER',
            etiqueta: VISTAS.POR_VENCER.texto,
            valor: porVencer.data?.meta.total ?? 0,
          },
          {
            clave: 'VENCIDAS',
            etiqueta: VISTAS.VENCIDAS.texto,
            valor: vencidas.data?.meta.total ?? 0,
            noche: true,
          },
          { clave: 'TODAS', etiqueta: VISTAS.TODAS.texto, valor: todas.data?.meta.total ?? 0 },
        ]}
        activa={vista}
        alCambiar={cambiarCifra}
      />

      <LeyendaEstados dominio="cuota" />

      <div className="flex flex-wrap items-start gap-3">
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
        {filtrosActivos ? (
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

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <p className="text-label font-semibold" data-testid="conteo-cartera">
            {meta ? `${meta.total} cuotas` : 'Cuotas'}
          </p>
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
          pageSize={PAGE_SIZE}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}
    </div>
  );
}
