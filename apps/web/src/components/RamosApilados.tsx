import { cn } from '@/lib/utils';

import { iconoDeRamo } from './ramos';

interface RamoApilado {
  codigo: string;
  nombre: string;
}

interface Props {
  ramos: RamoApilado[];
  totalPolizas?: number;
}

const MAX_VISIBLES = 2;

/**
 * Íconos de ramo apilados (DESIGN.md §Lista de datos): hasta dos círculos y «+N», con el conteo de
 * pólizas al lado. El conjunto se nombra completo: el icono nunca va solo.
 */
export function RamosApilados({ ramos, totalPolizas }: Props) {
  if (ramos.length === 0) {
    return null;
  }

  const visibles = ramos.slice(0, MAX_VISIBLES);
  const restantes = ramos.length - visibles.length;
  const etiqueta = `${visibles.map((ramo) => ramo.nombre).join(', ')}${
    restantes > 0 ? ` y ${restantes} más` : ''
  }`;

  return (
    <span className="inline-flex items-center gap-2.5">
      <span role="img" aria-label={etiqueta} className="inline-flex items-center">
        {visibles.map((ramo, indice) => {
          const { icono: Icono, clave } = iconoDeRamo(ramo.codigo);
          return (
            <span
              key={`${ramo.codigo}-${indice}`}
              aria-hidden="true"
              data-ramo={clave}
              className={cn(
                'inline-flex size-7 items-center justify-center rounded-full border-2 border-card bg-card text-link shadow-[inset_0_0_0_1px_var(--border)]',
                indice > 0 && '-ml-2',
              )}
            >
              <Icono aria-hidden="true" className="size-4" />
            </span>
          );
        })}

        {restantes > 0 ? (
          <span
            aria-hidden="true"
            className="-ml-2 inline-flex size-7 items-center justify-center rounded-full border-2 border-card bg-card text-caption font-bold text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]"
          >
            +{restantes}
          </span>
        ) : null}
      </span>

      {totalPolizas !== undefined ? (
        <span className="inline-flex size-[26px] items-center justify-center rounded-sm bg-secondary text-caption font-bold text-foreground">
          {totalPolizas}
        </span>
      ) : null}
    </span>
  );
}
