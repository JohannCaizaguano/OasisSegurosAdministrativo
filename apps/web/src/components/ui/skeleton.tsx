import { cn } from '@/lib/utils';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  // Barrido suave de hueso sobre arena: dice «cargando» sin parpadear; con movimiento reducido, quieto.
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-md bg-secondary motion-safe:after:absolute motion-safe:after:inset-0 motion-safe:after:animate-brillo motion-safe:after:bg-[linear-gradient(90deg,transparent_0%,var(--background)_50%,transparent_100%)] motion-safe:after:content-[""]',
        className,
      )}
      {...props}
    />
  );
}
