import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Encabezado } from '@/components/layout/Encabezado';
import { Paginacion } from '@/components/Paginacion';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { useMisRecibosPortal } from '../hooks';

const PAGE_SIZE = 8;

/** `/portal/recibos`: los recibos del cliente, con su estado y su versión imprimible. */
export function PortalRecibosPage() {
  const [pagina, setPagina] = useState(1);
  const consulta = useMisRecibosPortal(pagina);
  const recibos = consulta.data?.data ?? [];
  const total = consulta.data?.meta.total ?? 0;

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mis recibos"
        descripcion="Cada pago validado emite un recibo que puede imprimir o guardar."
      />

      {consulta.isLoading ? (
        <Card>
          <CardContent className="pt-5">
            <p className="text-muted-foreground">Cargando sus recibos…</p>
          </CardContent>
        </Card>
      ) : consulta.isError ? (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : recibos.length === 0 ? (
        <AvisoVacio icono={Receipt} descripcion="Cada pago validado emite un recibo verificable.">
          Sin recibos todavía
        </AvisoVacio>
      ) : (
        <Card>
          <CardContent className="pt-5">
            <ul aria-label="Mis recibos" className="m-0 list-none divide-y divide-border p-0">
              {recibos.map((recibo) => (
                <li
                  key={recibo.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="grid min-w-0 gap-0.5">
                    <p className="cifra text-label font-semibold break-all">{recibo.codigo}</p>
                    <p className="text-caption text-muted-foreground">
                      Póliza <span className="cifra">{recibo.numeroPoliza}</span> ·{' '}
                      <span className="cifra">{formatearFecha(recibo.fechaPago)}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="cifra text-label font-semibold">
                      {formatearMoneda(recibo.monto)}
                    </span>
                    <EstadoInsignia dominio="recibo" estado={recibo.estado} />
                    <Button asChild variant="secondary" size="sm">
                      <Link
                        viewTransition
                        to={`/portal/recibos/${recibo.id}`}
                        aria-label={`Ver e imprimir el recibo ${recibo.codigo}`}
                      >
                        Ver e imprimir
                      </Link>
                    </Button>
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
