import { useEffect, useState, type ReactNode } from 'react';

import isologo from '@/assets/isologo-oasis.webp';
import fotoOasis from '@/assets/oasis.webp';
import { cn } from '@/lib/utils';

/** Bienvenida sobre la fotografía del oasis (DESIGN.md, signature) y formulario de 480 px. */
export function LayoutAuth({ children }: { children: ReactNode }) {
  // La foto se acerca de 1,06 a 1 una sola vez; con movimiento reducido el cambio es inmediato.
  const [fotoLista, setFotoLista] = useState(false);
  useEffect(() => {
    const cuadro = requestAnimationFrame(() => setFotoLista(true));
    return () => cancelAnimationFrame(cuadro);
  }, []);

  return (
    <div className="flex min-h-dvh flex-wrap bg-background">
      <section
        aria-label="Oasis Seguros"
        className="relative flex min-h-[340px] flex-[1_1_480px] flex-col items-center justify-center overflow-hidden bg-sidebar px-4 pt-8 pb-16 text-center sm:min-h-[480px] sm:px-6 min-[920px]:min-h-[560px] min-[920px]:justify-start min-[920px]:pt-[clamp(48px,10vh,120px)] min-[920px]:pb-16"
      >
        <img
          src={fotoOasis}
          alt=""
          width={960}
          height={960}
          draggable={false}
          className={cn(
            'absolute inset-0 size-full object-cover transition-transform duration-[1200ms] ease-out-fuerte',
            fotoLista ? 'scale-100' : 'scale-[1.06]',
          )}
        />
        <div aria-hidden="true" className="absolute inset-0 bg-[image:var(--velo-foto)]" />
        <div className="relative isolate flex max-w-[680px] flex-col items-center">
          <div
            aria-hidden="true"
            className="absolute -inset-x-[12%] top-[34%] -bottom-[36%] -z-10 bg-[image:var(--velo-texto)]"
          />
          <img
            src={isologo}
            alt="Oasis Seguros"
            width={236}
            height={236}
            draggable={false}
            className="aspect-square w-[104px] animate-pop [filter:var(--sombra-isologo)] sm:w-[clamp(150px,17vw,236px)]"
          />
          <p className="mt-4 animate-rise font-heading [animation-delay:450ms] text-display font-bold text-balance text-sidebar-foreground [text-shadow:var(--sombra-texto-foto)] sm:mt-[clamp(28px,5vh,56px)]">
            Bienvenido a Oasis Seguros
          </p>
          <p className="mt-3 animate-rise-tarde text-title [animation-delay:600ms] text-sidebar-foreground [text-shadow:var(--sombra-texto-foto)]">
            Sus pólizas, cuotas y recibos en un solo lugar.
          </p>
          <span
            aria-hidden="true"
            className="mt-5 h-[3px] w-20 animate-crecer-x rounded-full bg-[image:var(--gold-gradient)] [animation-delay:800ms]"
          />
        </div>
      </section>
      {/* Apilado (bajo 920 px), el formulario sube sobre la foto como una hoja y queda a la vista. */}
      <main className="relative z-10 -mt-6 grid flex-[1_1_440px] place-items-center rounded-t-xl bg-background px-4 pt-9 pb-11 min-[920px]:mt-0 min-[920px]:rounded-none min-[920px]:pt-11 min-[920px]:pb-20">
        {children}
        <footer className="mt-7 grid w-full max-w-[480px] gap-1 border-t border-border pt-4 text-caption text-muted-foreground">
          <p>© 2026 Oasis Seguros · Quito, Ecuador</p>
          <p>Sus datos se usan solo para la gestión de pólizas, cuotas y recibos.</p>
        </footer>
      </main>
    </div>
  );
}
