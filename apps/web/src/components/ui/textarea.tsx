import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Área de texto con la caja y el foco de `Input`: 48 px de alto mínimo y el alto lo fija `rows`.
 * Foco: borde de 2 px en tinta con halo dorado; error (`aria-invalid`): borde de 2 px rojo. El
 * padding vertical se compensa 1 px para que el texto no salte al engrosar el borde.
 */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'flex min-h-input w-full min-w-0 rounded-md border border-input bg-card px-[14px] py-3 text-base text-foreground placeholder:text-muted-foreground transition-[border-color,box-shadow] duration-150 hover:border-foreground/60 focus-visible:border-2 focus-visible:border-foreground focus-visible:px-[13px] focus-visible:py-[11px] focus-visible:shadow-[0_0_0_4px_var(--anillo-campo)] focus-visible:outline-none aria-invalid:border-2 aria-invalid:border-destructive aria-invalid:px-[13px] aria-invalid:py-[11px] aria-invalid:focus-visible:border-destructive disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  );
}
