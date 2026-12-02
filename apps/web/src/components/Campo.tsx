import { CircleAlert, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';

import { Label } from '@/components/ui/label';

interface AtributosCampo {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

export interface CampoProps {
  id: string;
  label: string;
  error?: string;
  /** Ayuda permanente del control; su id se enlaza junto con el del error. */
  ayuda?: string;
  /**
   * Validación en vivo: `true` cuando el campo ya se tocó y es válido. Con la prop presente, el
   * campo pinta a la derecha un icono de éxito o de error; el control debe reservar `pr-11`.
   */
  valido?: boolean;
  children: (atributos: AtributosCampo) => ReactNode;
}

/** Label, control, ayuda y error de un campo, con el ARIA consistente en un solo sitio. */
export function Campo({ id, label, error, ayuda, valido, children }: CampoProps) {
  const descrito = [error ? `${id}-error` : null, ayuda ? `${id}-ayuda` : null]
    .filter(Boolean)
    .join(' ');

  const control = children({
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': descrito || undefined,
  });

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {valido === undefined ? (
        control
      ) : (
        <div className="relative">
          {control}
          {error ? (
            <CircleAlert
              aria-hidden="true"
              data-validez="error"
              className="pointer-events-none absolute top-1/2 right-3.5 size-[18px] -translate-y-1/2 animate-menu text-destructive"
            />
          ) : valido ? (
            <CircleCheck
              aria-hidden="true"
              data-validez="ok"
              className="pointer-events-none absolute top-1/2 right-3.5 size-[18px] -translate-y-1/2 animate-menu text-estado-exito"
            />
          ) : null}
        </div>
      )}
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-caption text-muted-foreground">
          {ayuda}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="animate-aviso text-caption font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
