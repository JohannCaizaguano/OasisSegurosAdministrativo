import { contrasenaPoliticaSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, CircleAlert, LoaderCircle, LockKeyhole } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';

import { CampoContrasena } from '@/components/CampoContrasena';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';

import { LayoutAuth } from '../components/LayoutAuth';
import { useRestablecerContrasena } from '../hooks';
import { sacudirFormulario } from '../sacudir';

const formularioRestablecerSchema = z
  .object({
    nuevaContrasena: contrasenaPoliticaSchema,
    confirmacion: z.string().min(1, 'Confirme la nueva contraseña'),
  })
  .refine((datos) => datos.confirmacion === datos.nuevaContrasena, {
    path: ['confirmacion'],
    message: 'La confirmación no coincide con la nueva contraseña',
  });

type FormularioRestablecerInput = z.infer<typeof formularioRestablecerSchema>;

function extraerTokenDelHash(): string | null {
  const hash = window.location.hash;
  if (!hash || hash.length <= 1) {
    return null;
  }
  const params = new URLSearchParams(hash.slice(1));
  const token = params.get('token')?.trim();
  return token ? token : null;
}

interface IssueValidacion {
  path?: unknown;
  message?: unknown;
}

function esErrorDeNuevaContrasena(error: ApiError): string | null {
  const detalles = error.details;
  if (Array.isArray(detalles)) {
    for (const issue of detalles as IssueValidacion[]) {
      if (
        Array.isArray(issue.path) &&
        issue.path[0] === 'nuevaContrasena' &&
        typeof issue.message === 'string'
      ) {
        return issue.message;
      }
    }
  }
  if (detalles && typeof detalles === 'object') {
    const { campo, motivo } = detalles as { campo?: unknown; motivo?: unknown };
    if (campo === 'nuevaContrasena' || motivo === 'CONTRASENA_DEBIL') {
      return error.message;
    }
  }
  return null;
}

/** HU-31: restablecimiento de contraseña leyendo el token desde el fragmento `#token=...`. */
export function RestablecerPage() {
  const navigate = useNavigate();
  const restablecer = useRestablecerContrasena();
  const [token] = useState<string | null>(() => extraerTokenDelHash());
  const [errorApi, setErrorApi] = useState<string | null>(null);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const formulario = useForm<FormularioRestablecerInput>({
    resolver: zodResolver(formularioRestablecerSchema),
    defaultValues: { nuevaContrasena: '', confirmacion: '' },
  });

  const enviar = formulario.handleSubmit(
    (datos, evento) => {
      if (!token) {
        return;
      }
      const formularioHtml = evento?.target instanceof Element ? evento.target : null;
      setErrorApi(null);
      restablecer.mutate(
        { token, nuevaContrasena: datos.nuevaContrasena },
        {
          onSuccess: () => {
            toast.success('Contraseña restablecida. Ya puede iniciar sesión.');
            void navigate('/login', {
              replace: true,
              state: {
                avisoRecuperacion:
                  'Su contraseña se restableció correctamente. Inicie sesión con su nueva contraseña.',
              },
            });
          },
          onError: (error) => {
            if (error instanceof ApiError) {
              const mensajeCampo = esErrorDeNuevaContrasena(error);
              if (mensajeCampo) {
                formulario.setError(
                  'nuevaContrasena',
                  { message: mensajeCampo },
                  { shouldFocus: true },
                );
                sacudirFormulario(formularioHtml);
                return;
              }
              setErrorApi(error.message);
            } else {
              setErrorApi('No fue posible restablecer la contraseña. Intente nuevamente.');
            }
            sacudirFormulario(formularioHtml);
          },
        },
      );
    },
    (_errores, evento) =>
      sacudirFormulario(evento?.target instanceof Element ? evento.target : null),
  );

  const errores = formulario.formState.errors;

  return (
    <LayoutAuth>
      <div className="flex w-full max-w-[480px] flex-col gap-5">
        <div
          style={{ '--i': 1 } as CSSProperties}
          className="flex animate-fila flex-col gap-2 escalonado"
        >
          <h1 className="text-display font-bold">Nueva contraseña</h1>
          <p className="text-base text-muted-foreground">
            Elija una contraseña nueva para su cuenta. Al guardarla se cerrarán sus sesiones
            abiertas.
          </p>
        </div>

        {!token ? (
          <div className="grid gap-5" data-testid="restablecer-sin-token">
            <p
              role="alert"
              className="flex animate-aviso items-start gap-2.5 rounded-md bg-estado-error-fondo px-3.5 py-3 font-medium text-estado-error"
            >
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              El enlace de recuperación no es válido o está incompleto. Solicite uno nuevo para
              restablecer su contraseña.
            </p>
            <div className="grid gap-3">
              <Button asChild size="login">
                <Link viewTransition to="/recuperar">
                  Solicitar nuevo enlace
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <div className="text-center">
                <Link
                  viewTransition
                  to="/login"
                  className="inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-link underline underline-offset-3 hover:decoration-2"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Volver a iniciar sesión
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-5"
            onSubmit={enviar}
            noValidate
            data-testid="formulario-restablecer"
          >
            {errorApi && (
              <div
                role="alert"
                data-testid="error-restablecer"
                className="grid animate-aviso gap-2 rounded-md bg-estado-error-fondo px-3.5 py-3 font-medium text-estado-error"
              >
                <p className="flex items-start gap-2.5">
                  <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                  <span>{errorApi}</span>
                </p>
                <Link
                  viewTransition
                  to="/recuperar"
                  className="pl-7 text-caption font-semibold text-link underline underline-offset-3"
                >
                  Solicitar un nuevo enlace de recuperación
                </Link>
              </div>
            )}

            <div
              style={{ '--i': 2 } as CSSProperties}
              className="flex animate-fila flex-col gap-1.5 escalonado"
            >
              <Label htmlFor="nueva-contrasena">Nueva contraseña</Label>
              <div className="group relative">
                <LockKeyhole
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground group-hover:text-foreground"
                />
                <CampoContrasena
                  id="nueva-contrasena"
                  autoComplete="new-password"
                  className="h-[54px] pl-12 focus-visible:pl-[47px] aria-invalid:pl-[47px]"
                  aria-invalid={errores.nuevaContrasena ? true : undefined}
                  aria-describedby={
                    errores.nuevaContrasena
                      ? 'nueva-contrasena-ayuda nueva-contrasena-error'
                      : 'nueva-contrasena-ayuda'
                  }
                  {...formulario.register('nuevaContrasena')}
                />
              </div>
              <p id="nueva-contrasena-ayuda" className="text-caption text-muted-foreground">
                Mínimo 12 caracteres. Evite contraseñas comunes o datos personales.
              </p>
              {errores.nuevaContrasena && (
                <p
                  id="nueva-contrasena-error"
                  role="alert"
                  className="animate-aviso text-caption font-medium text-destructive"
                >
                  {errores.nuevaContrasena.message}
                </p>
              )}
            </div>

            <div
              style={{ '--i': 3 } as CSSProperties}
              className="flex animate-fila flex-col gap-1.5 escalonado"
            >
              <Label htmlFor="confirmar-contrasena">Confirmar nueva contraseña</Label>
              <div className="group relative">
                <LockKeyhole
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground group-hover:text-foreground"
                />
                <CampoContrasena
                  id="confirmar-contrasena"
                  autoComplete="new-password"
                  className="h-[54px] pl-12 focus-visible:pl-[47px] aria-invalid:pl-[47px]"
                  aria-invalid={errores.confirmacion ? true : undefined}
                  aria-describedby={errores.confirmacion ? 'confirmar-contrasena-error' : undefined}
                  {...formulario.register('confirmacion')}
                />
              </div>
              {errores.confirmacion && (
                <p
                  id="confirmar-contrasena-error"
                  role="alert"
                  className="animate-aviso text-caption font-medium text-destructive"
                >
                  {errores.confirmacion.message}
                </p>
              )}
            </div>

            <div
              style={{ '--i': 4 } as CSSProperties}
              className="grid animate-fila gap-3 escalonado"
            >
              <Button
                type="submit"
                size="login"
                disabled={restablecer.isPending}
                data-testid="boton-restablecer"
                className="group/boton"
              >
                {restablecer.isPending ? (
                  <>
                    <LoaderCircle aria-hidden="true" className="animate-spin" />
                    Guardando…
                  </>
                ) : (
                  <>
                    Restablecer contraseña
                    <ArrowRight
                      aria-hidden="true"
                      className="transition-transform duration-150 group-hover/boton:translate-x-0.5"
                    />
                  </>
                )}
              </Button>
              <div className="text-center">
                <Link
                  viewTransition
                  to="/login"
                  className="inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-link underline underline-offset-3 hover:decoration-2"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Volver a iniciar sesión
                </Link>
              </div>
            </div>
          </form>
        )}
      </div>
    </LayoutAuth>
  );
}
