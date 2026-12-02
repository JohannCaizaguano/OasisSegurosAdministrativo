import type { Usuario } from '@oasis/shared';

import { ROL_EN_PALABRAS } from '@/components/layout/cuenta';
import { cn } from '@/lib/utils';

/**
 * Etiqueta de rol (DESIGN.md §Administración): rectángulo sin icono, oro sobre la noche para el
 * administrador y tinta sobre arena hundida para el resto. El rol no es un estado.
 */
export function EtiquetaRol({ rol }: { rol: Usuario['rol'] }) {
  const esAdmin = rol === 'ADMIN';
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit items-center rounded-sm px-[9px] text-mini font-bold tracking-[0.04em] whitespace-nowrap',
        esAdmin ? 'bg-sidebar text-sidebar-primary' : 'bg-secondary text-foreground',
      )}
    >
      {ROL_EN_PALABRAS[rol]}
    </span>
  );
}
