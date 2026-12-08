import { ArrowLeft, Download, Printer, SearchX } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { ReciboImprimible } from '../components/ReciboImprimible';
import { useDescargarReciboPdf, useReciboImprimible } from '../hooks';

/** `/recibos/:id/imprimir` (personal) y `/portal/recibos/:id` (cliente), D8. */
export function ReciboImprimiblePage() {
  const { id } = useParams<{ id: string }>();
  const esCliente = useAuthStore((estado) => estado.usuario?.rol === 'CLIENTE');
  const consulta = useReciboImprimible(id, esCliente);
  const descargarPdf = useDescargarReciboPdf(esCliente);
  const volver = esCliente
    ? { a: '/portal', texto: 'Volver al inicio' }
    : { a: `/recibos/${id}`, texto: 'Volver al recibo' };
  const noEncontrado = consulta.error instanceof ApiError && consulta.error.statusCode === 404;

  return (
    <div className="grid gap-4">
      <div data-no-imprimir className="flex flex-wrap items-center justify-between gap-3">
        <Link
          viewTransition
          to={volver.a}
          className="inline-flex min-h-control items-center gap-1.5 font-semibold text-link underline underline-offset-3"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {volver.texto}
        </Link>
        {consulta.data && id ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={descargarPdf.isPending}
              onClick={() => descargarPdf.mutate({ id, codigo: consulta.data.codigo })}
            >
              <Download aria-hidden="true" />
              {descargarPdf.isPending ? 'Descargando…' : 'Descargar PDF'}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer aria-hidden="true" /> Imprimir o guardar PDF
            </Button>
          </div>
        ) : null}
      </div>

      {consulta.isLoading ? (
        <Skeleton className="mx-auto h-[600px] w-full max-w-[720px]" />
      ) : consulta.data ? (
        <ReciboImprimible recibo={consulta.data} />
      ) : noEncontrado ? (
        <AvisoVacio
          icono={SearchX}
          descripcion="El recibo no existe o no pertenece a su cuenta. Revise el enlace."
        >
          No encontrado
        </AvisoVacio>
      ) : (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      )}
    </div>
  );
}
