import { cn } from '@/lib/utils';

import { CLASES_TONO, presentacionDe, type Dominio, type EstadoDe } from './estados';

type Props = {
  [D in Dominio]: {
    dominio: D;
    estado: EstadoDe<D>;
    className?: string;
    'data-testid'?: string;
  };
}[Dominio];

/** Estado = texto + icono + color (DESIGN.md §Insignias). El texto es el nombre accesible. */
export function EstadoInsignia({ dominio, estado, className, 'data-testid': testId }: Props) {
  const { tono, icono: Icono, texto } = presentacionDe(dominio, estado);

  return (
    <span
      data-tono={tono}
      // El código técnico queda como atributo: las pruebas lo leen sin depender del texto.
      data-estado={estado}
      data-testid={testId}
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-full py-1 pr-[11px] pl-2 text-caption leading-none font-semibold whitespace-nowrap transition-colors duration-150',
        CLASES_TONO[tono],
        className,
      )}
    >
      {/* El trazo de lucide queda alto frente a la x de Figtree: medio píxel abajo lo centra. */}
      <Icono
        aria-hidden="true"
        className={cn(
          'size-3.5 shrink-0 translate-y-[0.5px]',
          // «En mora» parpadea en opacidad (DESIGN.md §Lista de datos) tres veces y se queda quieto:
          // un parpadeo infinito por fila mantiene la GPU trabajando sin que nadie mire.
          estado === 'EN_MORA' && 'motion-safe:animate-pulso-breve',
        )}
      />
      {texto}
    </span>
  );
}
