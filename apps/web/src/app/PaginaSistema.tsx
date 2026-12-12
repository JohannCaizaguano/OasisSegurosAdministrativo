import type { ReactNode } from 'react';

import isologo from '@/assets/isologo-oasis.webp';

interface Props {
  /** Cifra grande en Outfit («404»); decorativa, el título dice lo mismo en palabras. */
  cifra: string;
  titulo: string;
  frase: ReactNode;
  children: ReactNode;
}

/** Páginas del sistema (404 y error de la interfaz): isologo sobre la noche, cifra, frase y salidas. */
export function PaginaSistema({ cifra, titulo, frase, children }: Props) {
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <div className="grid w-full max-w-[520px] justify-items-center gap-6 text-center">
        <span className="grid size-24 animate-pop place-items-center rounded-full bg-sidebar shadow-noche">
          <img
            src={isologo}
            alt="Oasis Seguros"
            width={72}
            height={72}
            draggable={false}
            className="size-[72px]"
          />
        </span>
        <p
          aria-hidden="true"
          className="animate-rise font-heading text-[clamp(72px,14vw,120px)] leading-none font-bold tracking-[-0.03em] text-foreground [animation-delay:200ms]"
        >
          {cifra}
        </p>
        <div className="grid animate-fila gap-2 [animation-delay:320ms]">
          <h1 className="text-headline-movil font-bold riel:text-headline">{titulo}</h1>
          <div className="text-muted-foreground">{frase}</div>
        </div>
        <span
          aria-hidden="true"
          className="h-[3px] w-20 animate-crecer-x rounded-full bg-foreground [animation-delay:420ms]"
        />
        <div className="flex animate-fila flex-wrap justify-center gap-2.5 [animation-delay:480ms]">
          {children}
        </div>
      </div>
    </main>
  );
}
