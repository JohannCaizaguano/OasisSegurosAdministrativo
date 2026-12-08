import { Building2, Power, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Migas } from '@/components/layout/Migas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { usePolizas } from '@/features/polizas/hooks';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { useAseguradora, useDesactivarAseguradora, useReactivarAseguradora } from '../hooks';

const ASEGURADORAS = { a: '/admin?pestana=aseguradoras', texto: 'Aseguradoras' };
const PAGE_SIZE = 8;

const COLUMNAS: ColumnaLista[] = [
  { clave: 'ramo', encabezado: 'Ramo', oculta: 'medio' },
  { clave: 'vigencia', encabezado: 'Vigencia', oculta: 'angosta' },
  { clave: 'prima', encabezado: 'Prima', alineacion: 'derecha' },
  { clave: 'estado', encabezado: 'Estado' },
];

/** HU-76: ficha de la aseguradora con resumen de cartera y sus pólizas. */
export function AseguradoraDetallePage() {
  const { id } = useParams<{ id: string }>();
  const [pagina, setPagina] = useState(1);
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');

  const consulta = useAseguradora(id);
  const aseguradora = consulta.data;
  const polizasQuery = usePolizas({ aseguradoraId: id, page: pagina, pageSize: PAGE_SIZE }, !!id);
  const desactivar = useDesactivarAseguradora();
  const reactivar = useReactivarAseguradora();

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (consulta.isError || !aseguradora) {
    return (
      <div className="grid gap-4">
        <Migas anterior={ASEGURADORAS} actual="Aseguradora" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  const polizas = polizasQuery.data?.data ?? [];
  const meta = polizasQuery.data?.meta;

  const filas: FilaLista[] = polizas.map((poliza) => ({
    id: poliza.id,
    identidad: {
      titulo: (
        <Link
          viewTransition
          to={`/polizas/${poliza.id}`}
          className="cifra text-link underline underline-offset-3 hover:decoration-2"
        >
          {poliza.numero}
        </Link>
      ),
      tituloTexto: poliza.numero,
      apoyo: poliza.clienteNombre ?? '—',
      avatar: { icono: ShieldCheck },
    },
    resumen: <span className="cifra font-semibold">{formatearMoneda(poliza.primaTotal)}</span>,
    celdas: [
      <RamoEtiqueta codigo={poliza.ramoCodigo} nombre={poliza.ramo} />,
      <span className="cifra text-caption whitespace-nowrap text-muted-foreground">
        {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
      </span>,
      <span className="cifra font-semibold whitespace-nowrap">
        {formatearMoneda(poliza.primaTotal)}
      </span>,
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <EstadoInsignia dominio="poliza" estado={poliza.estado} />
        {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
      </span>,
    ],
  }));

  return (
    <div className="grid gap-5">
      <div className="lg:hidden">
        <Migas anterior={ASEGURADORAS} actual={aseguradora.nombre} />
      </div>

      <Encabezado
        titulo={aseguradora.nombre}
        icono={Building2}
        meta={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>
              RUC <span className="cifra">{aseguradora.ruc}</span>
            </span>
            <EstadoInsignia
              dominio="cliente"
              estado={aseguradora.activo ? 'ACTIVO' : 'DESACTIVADO'}
            />
          </span>
        }
      >
        <div>
          <BotonVolver a="/admin?pestana=aseguradoras" />
        </div>
        {esAdmin ? (
          aseguradora.activo ? (
            <Button
              type="button"
              variant="secondary"
              disabled={desactivar.isPending}
              onClick={() => desactivar.mutate(aseguradora.id)}
            >
              <Power aria-hidden="true" />
              Desactivar
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              disabled={reactivar.isPending}
              onClick={() => reactivar.mutate(aseguradora.id)}
            >
              <RotateCcw aria-hidden="true" />
              Reactivar
            </Button>
          )
        ) : null}
      </Encabezado>

      <section
        data-superficie="noche"
        aria-label="Resumen de cartera de la aseguradora"
        className="grid animate-panel gap-4 rounded-xl bg-sidebar bg-[image:var(--night-glow)] p-5 text-sidebar-foreground shadow-noche sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="grid gap-1">
          <span className="text-label text-sidebar-muted">Total pólizas</span>
          <span className="cifra text-cifra font-bold">{aseguradora.totalPolizas}</span>
        </div>
        <div className="grid gap-1">
          <span className="text-label text-sidebar-muted">Pólizas vigentes</span>
          <span className="cifra text-cifra font-bold">{aseguradora.polizasVigentes}</span>
        </div>
        <div className="grid gap-1">
          <span className="text-label text-sidebar-muted">Prima vigente</span>
          <span className="cifra text-cifra font-bold text-sidebar-primary">
            {formatearMoneda(aseguradora.primaVigenteTotal)}
          </span>
        </div>
        <div className="grid gap-1">
          <span className="text-label text-sidebar-muted">Cartera vencida</span>
          <span className="cifra text-cifra font-bold">
            {formatearMoneda(aseguradora.carteraVencidaTotal)}
          </span>
        </div>
      </section>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>
            Pólizas de {aseguradora.nombre}
            {meta ? ` (${meta.total})` : ''}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {polizasQuery.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : polizasQuery.isError ? (
            <AvisoError
              error={polizasQuery.error}
              alReintentar={() => void polizasQuery.refetch()}
            />
          ) : filas.length > 0 ? (
            <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Pólizas de la aseguradora" />
          ) : (
            <AvisoVacio descripcion="Las pólizas registradas con esta aseguradora aparecerán aquí.">
              Sin pólizas registradas
            </AvisoVacio>
          )}
        </CardContent>
      </Card>

      {meta && meta.totalPages > 1 ? (
        <Paginacion
          pagina={meta.page}
          pageSize={PAGE_SIZE}
          total={meta.total}
          cargando={polizasQuery.isFetching}
          alCambiar={setPagina}
        />
      ) : null}
    </div>
  );
}
