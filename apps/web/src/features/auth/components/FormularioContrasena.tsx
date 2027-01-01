import { cambiarContrasenaSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { CampoContrasena } from '@/components/CampoContrasena';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useCambiarContrasena } from '@/features/auth/hooks';
import { evaluarContrasena, requisitosPendientes } from '@/features/auth/fuerza-contrasena';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const formularioSchema = cambiarContrasenaSchema
  .safeExtend({
    confirmacion: z.string().min(1, 'Confirme la nueva contraseña'),
  })
  .refine((datos) => datos.confirmacion === datos.nueva, {
    path: ['confirmacion'],
    message: 'La confirmación no coincide con la nueva contraseña',
  })
  // El API exige 8; la pantalla pide los tres requisitos de DESIGN.md §Mi cuenta.
  .refine((datos) => requisitosPendientes(datos.nueva).length === 0, {
    path: ['nueva'],
    message: 'La nueva contraseña debe cumplir los tres requisitos',
  });

type FormularioInput = z.infer<typeof formularioSchema>;

interface IssueValidacion {
  path?: unknown;
  message?: unknown;
}

/** Mensaje del API para el campo `actual` o `nueva`, si la validación o regla de negocio señala ese campo. */
function errorPorCampo(error: ApiError): { campo: 'actual' | 'nueva'; mensaje: string } | null {
  const detalles = error.details;
  if (Array.isArray(detalles)) {
    for (const issue of detalles as IssueValidacion[]) {
      if (Array.isArray(issue.path) && typeof issue.message === 'string') {
        if (issue.path[0] === 'actual') {
          return { campo: 'actual', mensaje: issue.message };
        }
        if (issue.path[0] === 'nueva' || issue.path[0] === 'nuevaContrasena') {
          return { campo: 'nueva', mensaje: issue.message };
        }
      }
    }
    return null;
  }
  if (detalles && typeof detalles === 'object') {
    const { campo, motivo } = detalles as { campo?: unknown; motivo?: unknown };
    if (campo === 'actual') {
      return { campo: 'actual', mensaje: error.message };
    }
    if (campo === 'nueva' || campo === 'nuevaContrasena' || motivo === 'CONTRASENA_DEBIL') {
      return { campo: 'nueva', mensaje: error.message };
    }
  }
  return null;
}

const SEGMENTOS = [1, 2, 3, 4] as const;
const TONO_NIVEL = [
  '',
  'bg-estado-error',
  'bg-estado-aviso',
  'bg-estado-proceso',
  'bg-estado-exito',
];
const TEXTO_NIVEL = [
  'text-muted-foreground',
  'text-estado-error',
  'text-estado-aviso',
  'text-estado-proceso',
  'text-estado-exito',
];

/** Requisitos marcados en vivo y medidor de fuerza; el texto del nivel es el dato, no el color. */
function GuiaContrasena({ valor }: { valor: string }) {
  const { requisitos, nivel, etiqueta } = evaluarContrasena(valor);
  return (
    <div id="nueva-guia" className="grid gap-3 rounded-md bg-background p-3.5">
      <div className="grid gap-1.5">
        <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
          {SEGMENTOS.map((segmento) => (
            <span key={segmento} className="h-1.5 overflow-hidden rounded-full bg-secondary">
              <span
                className={cn(
                  'block h-full origin-left rounded-full transition-[transform,background-color] duration-300 ease-cajon',
                  segmento <= nivel ? cn('scale-x-100', TONO_NIVEL[nivel]) : 'scale-x-0',
                )}
              />
            </span>
          ))}
        </div>
        <p data-testid="fuerza-contrasena" aria-live="polite" className="text-caption">
          Fuerza: <span className={cn('font-semibold', TEXTO_NIVEL[nivel])}>{etiqueta}</span>
        </p>
        <p className="text-caption text-muted-foreground">Todos los requisitos son obligatorios.</p>
      </div>
      <ul aria-label="Requisitos de la contraseña" className="grid gap-1.5 sm:grid-cols-2">
        {requisitos.map(({ clave, texto, cumple }) => (
          <li
            key={clave}
            data-cumple={cumple}
            className={cn(
              'flex items-center gap-2 text-caption transition-colors duration-150',
              cumple ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-5 shrink-0 place-items-center rounded-full transition-colors duration-150',
                cumple ? 'bg-estado-exito-fondo text-estado-exito' : 'bg-secondary',
              )}
            >
              {cumple ? <Check key="si" className="size-3.5 animate-menu" /> : null}
            </span>
            {texto}
            <span className="sr-only">{cumple ? ': cumple' : ': pendiente'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Cambio de contraseña con requisitos en vivo (DESIGN.md §Mi cuenta y sesiones). Es el mismo en
 * «Mi cuenta» y en el primer ingreso obligatorio; solo cambia el texto que lo envuelve.
 */
export function FormularioContrasena() {
  const cambiar = useCambiarContrasena();
  const formulario = useForm<FormularioInput>({
    resolver: zodResolver(formularioSchema),
    defaultValues: { actual: '', nueva: '', confirmacion: '' },
  });

  const enviar = formulario.handleSubmit((datos) => {
    cambiar.mutate(
      { actual: datos.actual, nueva: datos.nueva },
      {
        onSuccess: () => {
          toast.success('Contraseña actualizada. Se cerraron sus otras sesiones.');
          formulario.reset();
        },
        onError: (error) => {
          const errorCampo = error instanceof ApiError ? errorPorCampo(error) : null;
          if (errorCampo) {
            formulario.setError(
              errorCampo.campo,
              { message: errorCampo.mensaje },
              { shouldFocus: true },
            );
          } else {
            toast.error(
              error instanceof ApiError ? error.message : 'No fue posible cambiar la contraseña',
            );
          }
        },
      },
    );
  });

  const errores = formulario.formState.errors;
  const nueva = useWatch({ control: formulario.control, name: 'nueva' });
  const pendientes = requisitosPendientes(nueva);
  const completo = pendientes.length === 0;

  return (
    <form className="grid gap-5" onSubmit={enviar} data-testid="formulario-contrasena">
      <div className="grid gap-1.5">
        <Label htmlFor="actual">Contraseña actual</Label>
        <CampoContrasena
          id="actual"
          autoComplete="current-password"
          aria-invalid={errores.actual ? true : undefined}
          aria-describedby={errores.actual ? 'actual-error' : undefined}
          {...formulario.register('actual')}
        />
        {errores.actual ? (
          <p id="actual-error" role="alert" className="text-caption font-medium text-destructive">
            {errores.actual.message}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="nueva">Nueva contraseña</Label>
        <CampoContrasena
          id="nueva"
          autoComplete="new-password"
          aria-invalid={errores.nueva ? true : undefined}
          aria-describedby={errores.nueva ? 'nueva-guia nueva-error' : 'nueva-guia'}
          {...formulario.register('nueva')}
        />
        <GuiaContrasena valor={nueva} />
        {errores.nueva ? (
          <p id="nueva-error" role="alert" className="text-caption font-medium text-destructive">
            {errores.nueva.message}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="confirmacion">Confirmar nueva contraseña</Label>
        <CampoContrasena
          id="confirmacion"
          autoComplete="new-password"
          aria-invalid={errores.confirmacion ? true : undefined}
          aria-describedby={errores.confirmacion ? 'confirmacion-error' : undefined}
          {...formulario.register('confirmacion')}
        />
        {errores.confirmacion ? (
          <p
            id="confirmacion-error"
            role="alert"
            className="text-caption font-medium text-destructive"
          >
            {errores.confirmacion.message}
          </p>
        ) : null}
      </div>
      <div className="grid gap-2">
        <Button
          type="submit"
          disabled={cambiar.isPending || !completo}
          aria-describedby="motivo-cambio"
          data-testid="boton-cambiar-contrasena"
        >
          {cambiar.isPending ? 'Guardando…' : 'Cambiar contraseña'}
        </Button>
        <p
          id="motivo-cambio"
          aria-live="polite"
          data-testid="motivo-cambio"
          className="text-caption text-muted-foreground"
        >
          {completo
            ? 'Los requisitos están completos: puede guardar el cambio.'
            : `Para cambiar la contraseña falta: ${pendientes
                .map(({ texto: pendiente }) => pendiente.toLowerCase())
                .join(' · ')}.`}
        </p>
      </div>
    </form>
  );
}
