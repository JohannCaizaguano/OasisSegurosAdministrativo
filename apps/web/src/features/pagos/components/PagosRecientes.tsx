import { ETIQUETAS_METODO_PAGO, type Pago } from '@oasis/shared';
import { ArrowRight } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { tieneSeleccionTexto } from '@/lib/utils';

import { usePagos } from '../hooks';
import { VistaRapidaPago } from './VistaRapidaPago';

/** Pago en dos líneas compactas; un clic abre su vista rápida sin salir de la página. */
function FilaPago({ pago, indice, alAbrir }: { pago: Pago; indice: number; alAbrir: () => void }) {
  return (
    <li style={{ '--i': indice } as CSSProperties} className="animate-fila escalonado">
      <button
        type="button"
        onClick={(evento) => {
          if (!tieneSeleccionTexto(evento.currentTarget)) {
            alAbrir();
          }
        }}
        aria-label={`Ver el pago del ${formatearFecha(pago.fechaPago)} por ${formatearMoneda(pago.monto)}`}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-2 text-left select-text fila-interactiva"
      >
        <span className="grid min-w-0 gap-0.5">
          <span className="truncate text-label font-semibold" title={pago.referencia ?? undefined}>
            {pago.referencia ?? 'Sin referencia'}
          </span>
          <span className="truncate text-caption text-muted-foreground">
            <span className="cifra">{formatearFecha(pago.fechaPago)}</span> ·{' '}
            {ETIQUETAS_METODO_PAGO[pago.metodo]}
            {pago.numeroPoliza ? (
              <>
                {' '}
                · <span className="cifra">{pago.numeroPoliza}</span>
              </>
            ) : null}
          </span>
        </span>
        <span className="flex items-center gap-3">
          <span className="cifra text-label font-semibold whitespace-nowrap">
            {formatearMoneda(pago.monto)}
          </span>
          <EstadoInsignia dominio="pago" estado={pago.estado} />
        </span>
      </button>
    </li>
  );
}

/**
 * Pagos de una póliza o de un cliente en una tarjeta de altura acotada: filas compactas que abren
 * la vista rápida del pago (ADR-034) y un enlace a Pagos con el mismo filtro.
 */
export function PagosRecientes({
  polizaId,
  clienteId,
  mostrarPoliza = false,
}: {
  polizaId?: string;
  clienteId?: string;
  /** El número de póliza en cada fila: útil cuando la lista mezcla pólizas (la del cliente). */
  mostrarPoliza?: boolean;
}) {
  // ponytail: solo la primera página de 50 en el orden de D15 (por validar primero, luego por
  // fecha); quien necesite más sigue el enlace a Pagos, que pagina.
  const pagos = usePagos({ page: 1, pageSize: 50, polizaId, clienteId });
  const total = pagos.data?.meta.total;
  const [vista, setVista] = useState<Pago | null>(null);
  const filtro = polizaId ? `polizaId=${polizaId}` : `clienteId=${clienteId ?? ''}`;
  const filas = (pagos.data?.data ?? []).map((pago) => ({
    ...pago,
    numeroPoliza: mostrarPoliza ? pago.numeroPoliza : undefined,
  }));

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Pagos</CardTitle>
        <Link
          viewTransition
          to={`/pagos?${filtro}`}
          className="group inline-flex min-h-control items-center gap-1.5 text-label font-semibold text-link"
        >
          {total !== undefined ? `Ver los ${total} en Pagos` : 'Ver en Pagos'}
          <ArrowRight
            aria-hidden="true"
            className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
          />
        </Link>
      </CardHeader>
      <CardContent>
        {pagos.isLoading ? (
          <EsqueletoTabla />
        ) : pagos.isError ? (
          <AvisoError error={pagos.error} alReintentar={() => void pagos.refetch()} />
        ) : filas.length === 0 ? (
          <AvisoVacio descripcion="Los pagos registrados aparecerán aquí.">
            Sin pagos todavía
          </AvisoVacio>
        ) : (
          <ul
            aria-label={polizaId ? 'Pagos de la póliza' : 'Pagos del cliente'}
            className="m-0 grid max-h-[26rem] list-none gap-0.5 overflow-y-auto p-0"
          >
            {filas.map((pago, indice) => (
              <FilaPago key={pago.id} pago={pago} indice={indice} alAbrir={() => setVista(pago)} />
            ))}
          </ul>
        )}
      </CardContent>
      {vista ? (
        <VistaRapidaPago
          pago={vista}
          abierto
          alCambiarAbierto={(abierto) => !abierto && setVista(null)}
        />
      ) : null}
    </Card>
  );
}
