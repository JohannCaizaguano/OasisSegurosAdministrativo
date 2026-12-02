import { ArrowRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Icono en su contenedor redondeado: arena hundida con tinta, o el tono que se le pase. */
export function IconoCaja({
  Icono,
  className,
  tamano = 'md',
}: {
  Icono: LucideIcon;
  className?: string;
  tamano?: 'sm' | 'md';
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center bg-secondary text-foreground',
        tamano === 'md' ? 'size-10 rounded-lg' : 'size-8 rounded-md',
        className,
      )}
    >
      <Icono className={tamano === 'md' ? 'size-5' : 'size-4'} />
    </span>
  );
}

/** «Ver todo» de un encabezado de tarjeta: café de enlace con una flecha que avanza al pasar. */
export function EnlaceVerTodo({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      viewTransition
      to={to}
      className="group/ver inline-flex min-h-control items-center gap-1 font-semibold text-link underline underline-offset-3"
    >
      {children}
      <ArrowRight
        className="size-4 transition-transform duration-150 group-hover/ver:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

/** Tarjeta de papel del inicio: título `h2` con su icono y, a la derecha, su acción. */
export function TarjetaPanel({
  titulo,
  id,
  Icono,
  acciones,
  className,
  children,
}: {
  titulo: string;
  id: string;
  Icono: LucideIcon;
  acciones?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('h-full min-w-0 p-4 riel:p-5', className)}>
      <section aria-labelledby={id} className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="flex min-h-control items-center gap-3">
            <IconoCaja Icono={Icono} tamano="sm" />
            <h2 id={id} className="text-title font-bold">
              {titulo}
            </h2>
          </div>
          {acciones}
        </div>
        {children}
      </section>
    </Card>
  );
}
