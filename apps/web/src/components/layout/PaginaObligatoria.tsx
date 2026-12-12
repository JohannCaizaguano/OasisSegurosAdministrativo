import type { ReactNode } from 'react';

import isologo from '@/assets/isologo-oasis.webp';

/**
 * Cascarón de las pantallas que la sesión obliga a completar (contraseña y política): sin riel,
 * sin barra inferior y sin el menú de la cuenta, para que no haya otra salida que terminarlas.
 */
export function PaginaObligatoria({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background px-4 py-8 riel:px-6 riel:py-14">
      <main className="mx-auto grid w-full max-w-[620px] gap-6">
        <img
          src={isologo}
          alt="Oasis Seguros"
          width={56}
          height={56}
          draggable={false}
          className="size-14 animate-pop"
        />
        <div className="grid gap-2">
          <h1 className="text-headline-movil font-bold text-balance riel:text-headline">
            {titulo}
          </h1>
          <p className="max-w-[62ch] text-muted-foreground">{descripcion}</p>
        </div>
        {children}
        <p className="text-caption text-muted-foreground">
          Oasis Seguros · Quito, Ecuador · © 2026
        </p>
      </main>
    </div>
  );
}
