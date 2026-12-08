import type { EstadoRecibo } from '@oasis/shared';
import { ESTADOS_RECIBO } from '@oasis/shared';
import { ArrowRight, Ban, Clock, Receipt, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { BarraFiltros } from '@/components/BarraFiltros';
import { Campo } from '@/components/Campo';
import { CampoBusqueda } from '@/components/CampoBusqueda';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { FranjaCifras } from '@/components/FranjaCifras';
import { LeyendaEstados } from '@/components/LeyendaEstados';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectorCliente } from '@/features/clientes/components/SelectorCliente';
import { SelectorPoliza } from '@/features/pagos/components/SelectorPoliza';
import { acortarHash, formatearFecha } from '@/lib/format';
import { useDebounce } from '@/lib/use-debounce';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';

import { useRecibos } from '../hooks';

const PAGE_SIZE = 8;
const TODOS = 'TODOS';

const COLUMNAS: ColumnaLista[] = [
  { clave: 'anclado', encabezado: 'Registrado', oculta: 'medio' },
  { clave: 'registro', encabezado: 'Transacción', oculta: 'angosta' },
  { clave: 'estado', encabezado: 'Estado' },
  { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
];

/** El verificador vive arriba de Recibos (DESIGN.md §Navigation): código y a la verificación. */
function Verificador() {
  const navegar = useNavigate();
  const [codigo, setCodigo] = useState('');

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const limpio = codigo.trim().toUpperCase();
    navegar(limpio ? `/recibos/verificar/${encodeURIComponent(limpio)}` : '/recibos/verificar', {
      viewTransition: true,
    });
  }

  return (
    <Card className="min-w-0 animate-panel">
      <CardContent className="pt-5">
        <form
          role="search"
          aria-label="Verificar un recibo"
          onSubmit={enviar}
          className="grid items-end gap-x-5 gap-y-3 riel:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
        >
          <div className="flex items-start gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
              <ShieldCheck aria-hidden="true" className="size-[22px]" />
            </span>
            <div className="grid gap-0.5">
              <h2 className="text-title font-bold">Verificar un recibo</h2>
              <p className="text-caption text-muted-foreground">
                Escriba el código impreso en el recibo; el QR lleva al mismo resultado.
              </p>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="verificador-codigo">Código del recibo</Label>
            <div className="flex flex-wrap gap-2.5">
              <Input
                id="verificador-codigo"
                value={codigo}
                onChange={(evento) => setCodigo(evento.target.value)}
                placeholder="RC-XXXXXXXXXXXX"
                autoComplete="off"
                spellCheck={false}
                className="flex-[1_1_200px] font-mono uppercase placeholder:normal-case"
              />
              <Button type="submit" variant="secondary" className="min-h-input max-riel:flex-1">
                <Search aria-hidden="true" />
                Verificar
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function RecibosPage() {
  const filtrosUrl = useFiltrosEnUrl<'estado' | 'estados'>();
  // HU-30 y HU-59: el estado del recibo vive en la URL; las cifras del inicio y del anclaje
  // abren la lista ya filtrada y volver a Recibos desde el riel la deja limpia.
  const estado: EstadoRecibo | typeof TODOS =
    ESTADOS_RECIBO.find((valor) => valor === filtrosUrl.leer('estado')) ?? TODOS;
  // I-4: «En proceso» suma ENVIADO y PENDIENTE_ANCLAJE en un solo parámetro `estados`.
  const estadosUrl = filtrosUrl.leer('estados');
  const estados: EstadoRecibo[] | undefined = estadosUrl
    ? estadosUrl
        .split(',')
        .map((valor) => ESTADOS_RECIBO.find((candidato) => candidato === valor))
        .filter((valor): valor is EstadoRecibo => valor !== undefined)
    : undefined;
  const estadosValidos = estados && estados.length > 0 ? estados : undefined;
  const esEnProceso =
    !!estadosValidos?.includes('ENVIADO') && !!estadosValidos?.includes('PENDIENTE_ANCLAJE');
  const [busqueda, setBusqueda] = useState('');
  const [clienteId, setClienteId] = useState<string | undefined>(undefined);
  const [polizaId, setPolizaId] = useState<string | undefined>(undefined);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [generacion, setGeneracion] = useState(0);
  const [pagina, setPagina] = useState(1);

  const q = useDebounce(busqueda.trim(), 250) || undefined;
  const rangoInvalido = !!desde && !!hasta && desde > hasta;

  const filtrosBase = {
    q,
    clienteId,
    polizaId,
    desde: desde || undefined,
    hasta: rangoInvalido ? undefined : hasta || undefined,
  };

  const consulta = useRecibos({
    page: pagina,
    pageSize: PAGE_SIZE,
    estado: estado === TODOS ? undefined : estado,
    estados: estado === TODOS ? estadosValidos : undefined,
    ...filtrosBase,
  });
  // Las cifras solo leen `meta.total`: no sondean, el sondeo es de la lista visible.
  const anclados = useRecibos({ page: 1, pageSize: 1, estado: 'ANCLADO', ...filtrosBase }, false);
  // I-4: la cifra y la lista comparten los mismos dos estados.
  const enProceso = useRecibos(
    {
      page: 1,
      pageSize: 1,
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      ...filtrosBase,
    },
    false,
  );
  const fallidos = useRecibos({ page: 1, pageSize: 1, estado: 'FALLIDO', ...filtrosBase }, false);
  const anulados = useRecibos({ page: 1, pageSize: 1, estado: 'ANULADO', ...filtrosBase }, false);

  const recibos = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;

  const filas: FilaLista[] = recibos.map((recibo) => ({
    id: recibo.id,
    identidad: {
      // ponytail: `GET /recibos` no devuelve la póliza, el cliente ni el monto; el apoyo queda
      // en la fecha de emisión hasta que el API los exponga (fuera de esta frontera).
      titulo: (
        <Link
          viewTransition
          to={`/recibos/${recibo.id}`}
          data-testid={`enlace-recibo-${recibo.codigo}`}
          className="cifra text-link underline underline-offset-3 transition-[text-decoration-thickness] hover:decoration-2"
        >
          {recibo.codigo}
        </Link>
      ),
      tituloTexto: recibo.codigo,
      apoyo: `Emitido el ${formatearFecha(recibo.creadoEn)}`,
      avatar: { icono: Receipt },
    },
    resumen: recibo.ancladoEn ? `Registrado el ${formatearFecha(recibo.ancladoEn)}` : undefined,
    celdas: [
      <span className="cifra whitespace-nowrap">{formatearFecha(recibo.ancladoEn)}</span>,
      <span
        className="font-mono text-caption whitespace-nowrap text-muted-foreground"
        title={recibo.txHash ?? undefined}
      >
        {acortarHash(recibo.txHash)}
      </span>,
      <EstadoInsignia dominio="recibo" estado={recibo.estado} />,
      <Button asChild size="sm" variant="quiet" className="group/detalle">
        <Link
          viewTransition
          to={`/recibos/${recibo.id}`}
          aria-label={`Ver detalle del recibo ${recibo.codigo}`}
        >
          Ver detalle
          <ArrowRight
            aria-hidden="true"
            className="transition-transform duration-150 group-hover/detalle:translate-x-0.5 [tr:hover_&]:translate-x-0.5"
          />
        </Link>
      </Button>,
    ],
  }));

  function cambiarCifra(clave: string | null) {
    const esProceso = clave === 'PENDIENTE_ANCLAJE';
    filtrosUrl.cambiar({
      estado: esProceso ? undefined : ESTADOS_RECIBO.find((valor) => valor === clave),
      estados: esProceso ? 'ENVIADO,PENDIENTE_ANCLAJE' : undefined,
    });
    setPagina(1);
  }

  function limpiarFiltros() {
    filtrosUrl.cambiar({ estado: undefined, estados: undefined });
    setBusqueda('');
    setClienteId(undefined);
    setPolizaId(undefined);
    setDesde('');
    setHasta('');
    setPagina(1);
    setGeneracion((valor) => valor + 1);
  }

  const filtrosActivos = [
    estado !== TODOS || estadosValidos !== undefined,
    clienteId,
    polizaId,
    desde,
    hasta,
  ].filter(Boolean).length;
  const hayFiltros = filtrosActivos > 0 || busqueda.trim().length > 0;

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Recibos"
        icono={Receipt}
        descripcion="Recibos emitidos y el estado de su registro verificable. La lista se actualiza sola."
      />

      <Verificador />

      <FranjaCifras
        nombre="Filtrar recibos por estado"
        cifras={[
          {
            clave: 'ANCLADO',
            etiqueta: 'Anclados',
            valor: anclados.data?.meta.total ?? 0,
            icono: ShieldCheck,
          },
          // I-4: «En proceso» es ENVIADO + PENDIENTE_ANCLAJE, y la cifra y la lista coinciden.
          {
            clave: 'PENDIENTE_ANCLAJE',
            etiqueta: 'En proceso',
            valor: enProceso.data?.meta.total ?? 0,
            icono: Clock,
          },
          // «Fallidos» pide atención: solo un administrador puede reintentar; los pendientes se
          // reanclan solos.
          {
            clave: 'FALLIDO',
            etiqueta: 'Fallidos',
            valor: fallidos.data?.meta.total ?? 0,
            icono: TriangleAlert,
            atencion: true,
          },
          {
            clave: 'ANULADO',
            etiqueta: 'Anulados',
            valor: anulados.data?.meta.total ?? 0,
            icono: Ban,
          },
        ]}
        total={
          (anclados.data?.meta.total ?? 0) +
          (enProceso.data?.meta.total ?? 0) +
          (fallidos.data?.meta.total ?? 0) +
          (anulados.data?.meta.total ?? 0)
        }
        activa={estado !== TODOS ? estado : esEnProceso ? 'PENDIENTE_ANCLAJE' : null}
        alCambiar={cambiarCifra}
      />

      <LeyendaEstados dominio="recibo" />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <BarraFiltros
            conteo={
              <p className="text-label font-semibold" data-testid="conteo-recibos">
                {meta ? `${meta.total} recibos` : 'Recibos'}
              </p>
            }
            buscador={
              <CampoBusqueda
                id="buscar-recibos"
                aria-label="Buscar recibos"
                value={busqueda}
                placeholder="Buscar por código, póliza o cliente…"
                onChange={(evento) => {
                  setBusqueda(evento.target.value);
                  setPagina(1);
                }}
              />
            }
            activos={filtrosActivos}
            hayFiltros={hayFiltros}
            resultados={meta?.total}
            alLimpiar={limpiarFiltros}
          >
            <div className="w-full sm:w-44">
              <Campo id="filtro-desde-recibos" label="Desde">
                {(atributos) => (
                  <Input
                    {...atributos}
                    type="date"
                    value={desde}
                    onChange={(evento) => {
                      setDesde(evento.target.value);
                      setPagina(1);
                    }}
                  />
                )}
              </Campo>
            </div>
            <div className="w-full sm:w-44">
              <Campo
                id="filtro-hasta-recibos"
                label="Hasta"
                error={
                  rangoInvalido ? 'La fecha «hasta» no puede ser anterior a «desde»' : undefined
                }
              >
                {(atributos) => (
                  <Input
                    {...atributos}
                    type="date"
                    value={hasta}
                    min={desde || undefined}
                    onChange={(evento) => {
                      setHasta(evento.target.value);
                      setPagina(1);
                    }}
                  />
                )}
              </Campo>
            </div>
            <div className="grid w-full gap-2 sm:w-60">
              <Label htmlFor="filtro-poliza-recibos">Póliza</Label>
              <SelectorPoliza
                key={`recibo-poliza-${generacion}`}
                id="filtro-poliza-recibos"
                soloVigentes={false}
                valorInicial={polizaId}
                onChange={(id) => {
                  setPolizaId(id);
                  setPagina(1);
                }}
              />
            </div>
            <div className="grid w-full gap-2 sm:w-64">
              <Label htmlFor="filtro-cliente-recibos">Cliente</Label>
              <SelectorCliente
                key={`recibo-cliente-${generacion}`}
                id="filtro-cliente-recibos"
                valorInicial={clienteId}
                onChange={(id) => {
                  setClienteId(id);
                  setPagina(1);
                }}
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
            <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Recibos" />
          ) : (
            <AvisoVacio
              descripcion="Cada pago validado emite un recibo."
              accion={
                <Link
                  viewTransition
                  to="/pagos"
                  className="inline-flex min-h-control items-center font-semibold text-link underline underline-offset-3"
                >
                  Ir a Pagos
                </Link>
              }
            >
              Sin recibos todavía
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
