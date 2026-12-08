import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Encabezado } from '@/components/layout/Encabezado';
import { Paginacion } from '@/components/Paginacion';
import { Card, CardContent } from '@/components/ui/card';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { useMisPagosPortal } from '../hooks';

const PAGE_SIZE = 8;

/** `/portal/pagos`: todos los pagos del cliente, con su estado y el acceso a su detalle. */
export function PortalPagosPage() {
  const [pagina, setPagina] = useState(1);
  const consulta = useMisPagosPortal(pagina);
  const pagos = consulta.data?.data ?? [];
  const total = consulta.data?.meta.total ?? 0;

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mis pagos"
        icono={Receipt}
        descripcion="Cada pago reportado y lo que pasó con él: en revisión, validado con su recibo o rechazado."
      />

      {consulta.isLoading ? (
        <Card>
          <CardContent className="pt-5">
            <p className="text-muted-foreground">Cargando sus pagos…</p>
          </CardContent>
        </Card>
      ) : consulta.isError ? (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : pagos.length === 0 ? (
        <AvisoVacio
          icono={Receipt}
          descripcion="Cuando reporte un pago, aquí verá su avance y, si se valida, su recibo."
        >
          Sin pagos todavía
        </AvisoVacio>
      ) : (
        <Card>
          <CardContent className="pt-5">
            <ul aria-label="Mis pagos" className="m-0 list-none divide-y divide-border p-0">
              {pagos.map((pago) => (
                <li
                  key={pago.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="grid min-w-0 gap-0.5">
                    <p className="text-label font-semibold">
                      Póliza <span className="cifra">{pago.numeroPoliza ?? '—'}</span>
                    </p>
                    <p className="text-caption text-muted-foreground">
                      <span className="cifra">{formatearFecha(pago.fechaPago)}</span>
                      {pago.recibo ? (
                        <>
                          {' '}
                          · Recibo <span className="cifra">{pago.recibo.codigo}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="cifra text-label font-semibold">
                      {formatearMoneda(pago.monto)}
                    </span>
                    <EstadoInsignia dominio="pago" estado={pago.estado} />
                    <Link
                      viewTransition
                      to={`/portal/pagos/${pago.id}`}
                      aria-label={`Ver el pago del ${formatearFecha(pago.fechaPago)}`}
                      className="inline-flex min-h-control items-center rounded-md bg-secondary px-3.5 text-label font-semibold text-foreground transition-colors duration-150 hover:bg-primary hover:text-primary-foreground"
                    >
                      Ver detalle
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Paginacion
        pagina={pagina}
        pageSize={PAGE_SIZE}
        total={total}
        cargando={consulta.isFetching}
        alCambiar={setPagina}
      />
    </div>
  );
}
