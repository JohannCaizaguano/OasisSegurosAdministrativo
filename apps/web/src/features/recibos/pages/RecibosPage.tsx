import type { EstadoRecibo } from '@oasis/shared';
import { ESTADOS_RECIBO } from '@oasis/shared';
import { ArrowRight, Ban, Clock, Receipt, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { BarraFiltros } from '@/components/BarraFiltros';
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
import { acortarHash, formatearFecha } from '@/lib/format';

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
  const [estado, setEstado] = useState<EstadoRecibo | typeof TODOS>(TODOS);
  const [pagina, setPagina] = useState(1);

  const consulta = useRecibos({
    page: pagina,
    pageSize: PAGE_SIZE,
    estado: estado === TODOS ? undefined : estado,
  });
  // Las cifras solo leen `meta.total`: no sondean, el sondeo es de la lista visible.
  const anclados = useRecibos({ page: 1, pageSize: 1, estado: 'ANCLADO' }, false);
  const enProceso = useRecibos({ page: 1, pageSize: 1, estado: 'PENDIENTE_ANCLAJE' }, false);
  const fallidos = useRecibos({ page: 1, pageSize: 1, estado: 'FALLIDO' }, false);
  const anulados = useRecibos({ page: 1, pageSize: 1, estado: 'ANULADO' }, false);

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
    setEstado(ESTADOS_RECIBO.find((valor) => valor === clave) ?? TODOS);
    setPagina(1);
  }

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
          // ponytail: `GET /recibos` filtra por un solo estado; ENVIADO comparte «En proceso» y
          // aparece al quitar el filtro. La tarjeta con dos estados llega si el API la admite.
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
        activa={estado === TODOS ? null : estado}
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
            activos={0}
            hayFiltros={estado !== TODOS}
            alLimpiar={() => cambiarCifra(null)}
          />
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
