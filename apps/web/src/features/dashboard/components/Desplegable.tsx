import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Región que se abre con la transición de filas de grid (0fr → 1fr): no anima `height`. Cerrada
 * queda `inert` e invisible, así su contenido no recibe foco ni lo leen los lectores de pantalla.
 */
export function Desplegable({
  id,
  abierto,
  children,
}: {
  id: string;
  abierto: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className={cn(
        'grid transition-[grid-template-rows,visibility] duration-250 ease-[var(--ease-cajon)]',
        abierto ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]',
      )}
    >
      <div className="min-h-0 overflow-hidden" inert={!abierto}>
        {children}
      </div>
    </div>
  );
}
