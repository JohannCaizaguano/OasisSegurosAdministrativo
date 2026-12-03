import type { SolicitudTitular } from '@oasis/shared';
import { Clock, TriangleAlert } from 'lucide-react';

import { formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { describirPlazo } from '../plazo-solicitud';

/** D12: el plazo siempre en texto; el tono solo refuerza el aviso o el error. */
export function VencimientoSolicitud({ solicitud }: { solicitud: SolicitudTitular }) {
  if (solicitud.estado !== 'PENDIENTE') {
    return (
      <p className="text-caption text-muted-foreground">
        Resuelta el <span className="cifra">{formatearSoloFecha(solicitud.resueltaEn)}</span>
      </p>
    );
  }

  const { texto, tono } = describirPlazo(solicitud.venceEn);
  const Icono = tono === 'error' ? TriangleAlert : Clock;

  return (
    <p
      className={cn(
        'flex flex-wrap items-center gap-x-1.5 text-caption',
        tono === 'error'
          ? 'text-estado-error'
          : tono === 'aviso'
            ? 'text-estado-aviso'
            : 'text-muted-foreground',
      )}
    >
      <Icono aria-hidden="true" className="size-[13px] shrink-0" />
      <span data-plazo={tono} className="font-semibold">
        {texto}
      </span>
      <span className="text-muted-foreground">
        · vence el <span className="cifra">{formatearSoloFecha(solicitud.venceEn)}</span>
      </span>
    </p>
  );
}
