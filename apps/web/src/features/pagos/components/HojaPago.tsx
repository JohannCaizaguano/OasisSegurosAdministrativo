import { ETIQUETAS_METODO_PAGO, type Pago } from '@oasis/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { formatearFecha, formatearMoneda } from '@/lib/format';

import { ICONOS_METODO } from '../metodos';

function Dato({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{termino}</dt>
      <dd className="min-w-0 text-right font-semibold break-words">{children}</dd>
    </>
  );
}

/**
 * El documento del pago (DESIGN.md §Mesa de validación): una hoja con un giro de -0,6° sobre
 * arena hundida, para distinguir lo que notificó el cliente o la aseguradora de la interfaz.
 */
export function HojaPago({
  pago,
  cliente,
  enlazarPoliza = false,
}: {
  pago: Pago;
  cliente?: string;
  /** El número de póliza enlaza a su página (en el detalle; no a mitad de una validación). */
  enlazarPoliza?: boolean;
}) {
  const Icono = ICONOS_METODO[pago.metodo];
  return (
    <div className="rounded-lg bg-secondary p-3 sm:p-4">
      <div className="grid -rotate-[0.6deg] gap-3 rounded-md bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3 border-b border-dashed border-input pb-3">
          <div className="grid min-w-0 gap-0.5">
            <span className="text-caption text-muted-foreground">Referencia</span>
            <span className="font-mono text-label font-semibold break-all tabular-nums">
              {pago.referencia ?? 'Sin referencia'}
            </span>
          </div>
          <span className="cifra shrink-0 text-title font-bold">{formatearMoneda(pago.monto)}</span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-label">
          <Dato termino="Fecha de pago">
            <span className="cifra">{formatearFecha(pago.fechaPago)}</span>
          </Dato>
          <Dato termino="Método">
            <span className="inline-flex items-center gap-1.5">
              <Icono aria-hidden="true" className="size-4 shrink-0" />
              {ETIQUETAS_METODO_PAGO[pago.metodo]}
            </span>
          </Dato>
          <Dato termino="Póliza">
            {enlazarPoliza ? (
              <Link
                viewTransition
                to={`/polizas/${pago.polizaId}`}
                className="cifra text-link underline underline-offset-3 hover:decoration-2"
              >
                {pago.numeroPoliza ?? '—'}
              </Link>
            ) : (
              <span className="cifra">{pago.numeroPoliza ?? '—'}</span>
            )}
          </Dato>
          {cliente ? <Dato termino="Cliente">{cliente}</Dato> : null}
        </dl>
      </div>
    </div>
  );
}
