import { ChevronDown, Info } from 'lucide-react';
import type { ComponentProps } from 'react';

import { EstadoInsignia } from '@/components/EstadoInsignia';

import { ESTADOS, type Dominio, type Presentacion } from './estados';

/** Estados del dominio sin repetir los que comparten texto (p. ej. los dos «En proceso»). */
function estadosDistintos(dominio: Dominio): Array<[string, Presentacion]> {
  const vistos = new Set<string>();
  return Object.entries<Presentacion>(ESTADOS[dominio]).filter(([, { texto }]) => {
    if (vistos.has(texto)) {
      return false;
    }
    vistos.add(texto);
    return true;
  });
}

/** Leyenda plegable con `<details>` nativo: sin hover, funciona con teclado y en el celular. */
export function LeyendaEstados({ dominio }: { dominio: Dominio }) {
  return (
    <details data-testid="leyenda-estados" className="group/leyenda">
      {/* Un enlace discreto y no una tarjeta: la ayuda está a mano sin ocupar una fila de la vista. */}
      <summary className="inline-flex min-h-control cursor-pointer list-none items-center gap-1.5 rounded-md text-label font-semibold text-link underline-offset-3 hover:underline [&::-webkit-details-marker]:hidden">
        <Info aria-hidden="true" className="size-4 shrink-0" />
        ¿Qué significa cada estado?
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open/leyenda:rotate-180"
        />
      </summary>
      <dl className="mt-1 grid animate-aviso gap-3 rounded-md bg-card p-4 shadow-sm">
        {estadosDistintos(dominio).map(([estado, { descripcion }]) => (
          <div key={estado} className="grid items-start gap-1.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt>
              {/* El par dominio/estado viene de ESTADOS[dominio]; TypeScript no lo correlaciona. */}
              <EstadoInsignia {...({ dominio, estado } as ComponentProps<typeof EstadoInsignia>)} />
            </dt>
            <dd className="text-muted-foreground">{descripcion}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
