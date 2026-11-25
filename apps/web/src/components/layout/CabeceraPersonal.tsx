import { BuscadorGlobal } from '@/components/BuscadorGlobal';

import { MenuAvisos } from './MenuAvisos';
import { MenuUsuario } from './MenuUsuario';

/**
 * Cabecera del personal (DESIGN.md §Cabecera del personal): una línea sobre el lienzo con el
 * buscador global a la izquierda y los avisos y la cuenta a la derecha. Fija desde 760 px; en el
 * teléfono se desplaza con el contenido y deja de tapar la vista.
 */
export function CabeceraPersonal() {
  return (
    <header
      data-cabecera="personal"
      data-no-imprimir
      className="z-30 flex min-h-16 items-center gap-3 border-b border-border bg-background px-4 riel:sticky riel:top-0 riel:px-[30px]"
    >
      <BuscadorGlobal className="min-w-0 flex-1 riel:max-w-[480px]" />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <MenuAvisos />
        <MenuUsuario />
      </div>
    </header>
  );
}
