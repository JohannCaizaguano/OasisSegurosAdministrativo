import type { LucideIcon } from 'lucide-react';

import { CLASES_TONO, type Tono } from '@/components/estados';
import { cn } from '@/lib/utils';

/** Icono de estado dentro de un círculo de su tono; decorativo: el estado va también en texto. */
export function PuntoEstado({
  tono,
  icono: Icono,
  className,
}: {
  tono: Tono;
  icono: LucideIcon;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-tono={tono}
      className={cn(
        'relative flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5',
        CLASES_TONO[tono],
        className,
      )}
    >
      <Icono />
    </span>
  );
}
