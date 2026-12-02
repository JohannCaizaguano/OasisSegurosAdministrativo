import * as SheetPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

type Lado = 'izquierda' | 'derecha' | 'abajo';

const LADOS: Record<Lado, string> = {
  izquierda:
    'inset-y-0 left-0 h-full w-72 max-w-[85vw] data-[state=closed]:animate-hoja-izquierda-sale data-[state=open]:animate-hoja-izquierda',
  derecha:
    'inset-y-0 right-0 h-full w-72 max-w-[85vw] data-[state=closed]:animate-hoja-derecha-sale data-[state=open]:animate-hoja-derecha',
  // Hoja inferior del teléfono: sube desde el borde, con asa y el área segura del sistema.
  abajo:
    'inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-xl pt-7 pb-[calc(1rem+env(safe-area-inset-bottom))] data-[state=closed]:animate-hoja-abajo-sale data-[state=open]:animate-hoja-abajo',
};

export function SheetContent({
  className,
  children,
  lado = 'izquierda',
  ...props
}: ComponentProps<typeof SheetPrimitive.Content> & { lado?: Lado }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-velo-sale data-[state=open]:animate-velo" />
      <SheetPrimitive.Content
        className={cn(
          'fixed z-50 flex flex-col gap-4 bg-card p-4 shadow-lg',
          LADOS[lado],
          className,
        )}
        {...props}
      >
        {lado === 'abajo' ? (
          <span
            aria-hidden="true"
            className="absolute top-2.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-border"
          />
        ) : null}
        {children}
        <SheetPrimitive.Close className="absolute top-2 right-2 grid size-control place-items-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground">
          <X className="size-5" aria-hidden="true" />
          <span className="sr-only">Cerrar</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
