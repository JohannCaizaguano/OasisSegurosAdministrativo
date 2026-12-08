import { ETIQUETAS_METODO_PAGO } from '@oasis/shared';
import { Receipt, SearchX } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SeguimientoPago } from '@/features/dashboard/components/SeguimientoPago';
import { ApiError } from '@/lib/api-client';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { useMiPagoPortal } from '../hooks';

/** `/portal/pagos/:id`: qué pasó con un pago propio, a qué cuotas se aplicó y su recibo. */
export function PortalPagoDetallePage() {
  const { id } = useParams<{ id: string }>();
  const consulta = useMiPagoPortal(id);

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40 w-full rounded-lg" />
        <Skeleton className="h-52 w-full rounded-lg" />
      </div>
    );
  }

  if (consulta.error instanceof ApiError && consulta.error.statusCode === 404) {
    return (
      <div className="grid gap-4">
        <div>
          <BotonVolver a="/portal/pagos" />
        </div>
        <AvisoVacio
          icono={SearchX}
          descripcion="El pago no existe o no pertenece a su cuenta. Revise el enlace."
        >
          No encontrado
        </AvisoVacio>
      </div>
    );
  }

  if (!consulta.data) {
    return (
      <div className="grid gap-4">
        <BotonVolver a="/portal/pagos" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  const pago = consulta.data;

  return (
    <div className="grid gap-5">
      <div>
        <BotonVolver a="/portal/pagos" />
      </div>

      <Encabezado
        titulo={`Pago del ${formatearFecha(pago.fechaPago)}`}
        descripcion={
          <>
            Póliza <span className="cifra">{pago.numeroPoliza ?? '—'}</span> ·{' '}
            {ETIQUETAS_METODO_PAGO[pago.metodo]}
          </>
        }
      />

      <header
        data-superficie="noche"
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-sidebar bg-[image:var(--night-glow)] p-5 text-sidebar-foreground shadow-noche riel:p-6"
      >
        <p className="grid min-w-0 gap-0.5">
          <span className="text-label font-semibold text-sidebar-muted">Monto del pago</span>
          <span className="cifra text-cifra font-bold text-sidebar-primary">
            {formatearMoneda(pago.monto)}
          </span>
        </p>
        <EstadoInsignia dominio="pago" estado={pago.estado} />
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Seguimiento</CardTitle>
          </CardHeader>
          <CardContent>
            <SeguimientoPago pago={pago} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Datos del pago</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
              <div className="grid gap-0.5">
                <dt className="text-caption text-muted-foreground">Referencia</dt>
                <dd className="cifra font-semibold break-all">{pago.referencia ?? '—'}</dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-caption text-muted-foreground">Registrado</dt>
                <dd className="cifra">{formatearFecha(pago.createdAt)}</dd>
              </div>
              {pago.validadoEn ? (
                <div className="grid gap-0.5">
                  <dt className="text-caption text-muted-foreground">Validado</dt>
                  <dd className="cifra">{formatearFecha(pago.validadoEn)}</dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      </div>

      {pago.aplicaciones.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Cuotas cubiertas</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="m-0 list-none divide-y divide-border p-0">
              {pago.aplicaciones.map((aplicacion) => (
                <li
                  key={aplicacion.cuotaNumero}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="text-label font-semibold">Cuota {aplicacion.cuotaNumero}</span>
                  <span className="cifra text-label font-semibold">
                    {formatearMoneda(aplicacion.monto)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {pago.recibo ? (
        <Card>
          <CardHeader>
            <CardTitle>Recibo del pago</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Receipt aria-hidden="true" className="size-4 text-muted-foreground" />
              <span className="cifra font-semibold">{pago.recibo.codigo}</span>
              <EstadoInsignia dominio="recibo" estado={pago.recibo.estado} />
            </span>
            <Link
              viewTransition
              to={`/portal/recibos/${pago.recibo.id}`}
              className="inline-flex min-h-control items-center rounded-md bg-secondary px-3.5 text-label font-semibold text-foreground transition-colors duration-150 hover:bg-primary hover:text-primary-foreground"
            >
              Ver e imprimir el recibo
            </Link>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
