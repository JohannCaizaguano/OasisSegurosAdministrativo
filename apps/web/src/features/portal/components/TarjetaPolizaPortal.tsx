import type { MisPoliza } from '@oasis/shared';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ResumenPolizaPortal } from './ResumenPolizaPortal';

/** Tarjeta de la lista de pólizas: el resumen y el enlace a su detalle. */
export function TarjetaPolizaPortal({ poliza }: { poliza: MisPoliza }) {
  return (
    <li className="grid animate-fila gap-4 rounded-lg bg-card p-4 shadow-sm">
      <ResumenPolizaPortal poliza={poliza} />
      <Link
        viewTransition
        to={`/portal/polizas/${poliza.id}`}
        className="inline-flex min-h-control w-fit items-center gap-1.5 text-label font-semibold text-link"
      >
        Ver póliza {poliza.numero}
        <ChevronRight aria-hidden="true" className="size-4" />
      </Link>
    </li>
  );
}
