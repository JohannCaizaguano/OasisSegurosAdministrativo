import { solicitarRecuperacionSchema, type SolicitarRecuperacionInput } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, LoaderCircle, Mail } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';

import { LayoutAuth } from '../components/LayoutAuth';
import { useSolicitarRecuperacion } from '../hooks';
import { sacudirFormulario } from '../sacudir';

const MENSAJE_NEUTRO =
  'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.';

/** HU-31: solicitud de enlace de recuperación de contraseña por correo. */
export function RecuperarContrasenaPage() {
  const solicitar = useSolicitarRecuperacion();
  const [enviado, setEnviado] = useState(false);
  const [errorApi, setErrorApi] = useState<string | null>(null);

  const formulario = useForm<SolicitarRecuperacionInput>({
    resolver: zodResolver(solicitarRecuperacionSchema),
    defaultValues: { email: '' },
  });

  const enviar = formulario.handleSubmit(
    (datos, evento) => {
      const formularioHtml = evento?.target instanceof Element ? evento.target : null;
      setErrorApi(null);
      solicitar.mutate(datos, {
        onSuccess: () => {
          setEnviado(true);
        },
        onError: (error) => {
          setErrorApi(
            error instanceof ApiError
              ? error.message
              : 'No fue posible procesar su solicitud. Intente nuevamente.',
          );
          sacudirFormulario(formularioHtml);
        },
      });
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
          <h1 className="text-display font-bold">Recuperar contraseña</h1>
          <p className="text-base text-muted-foreground">
            Ingrese el correo electrónico de su cuenta y le enviaremos un enlace temporal para crear
            una nueva contraseña.
          </p>
        </div>

        {enviado ? (
          <div className="grid gap-5" data-testid="recuperar-enviado">
            <p
              role="status"
              className="flex animate-aviso items-start gap-2.5 rounded-md bg-estado-exito-fondo px-3.5 py-3 font-medium text-estado-exito"
            >
              <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              {MENSAJE_NEUTRO}
            </p>
            <p className="text-caption text-muted-foreground">
              El enlace vence en 30 minutos y solo puede utilizarse una vez. Revise también su
              carpeta de correo no deseado.
            </p>
            <Button asChild size="login">
              <Link viewTransition to="/login">
                <ArrowLeft aria-hidden="true" />
                Volver a iniciar sesión
              </Link>
            </Button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-5"
            onSubmit={enviar}
            noValidate
            data-testid="formulario-recuperar"
          >
            {errorApi && (
              <p
                role="alert"
                data-testid="error-recuperar"
                className="flex animate-aviso items-start gap-2.5 rounded-md bg-estado-error-fondo px-3.5 py-3 font-medium text-estado-error"
              >
                <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                {errorApi}
              </p>
            )}

            <div
              style={{ '--i': 2 } as CSSProperties}
              className="flex animate-fila flex-col gap-1.5 escalonado"
            >
              <Label htmlFor="recuperar-email">Correo electrónico</Label>
              <div className="group relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground group-hover:text-foreground"
                />
                <Input
                  id="recuperar-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="nombre@correo.ec"
                  className="h-[54px] pl-12 focus-visible:pl-[47px] aria-invalid:pl-[47px]"
                  aria-invalid={errores.email ? true : undefined}
                  aria-describedby={errores.email ? 'recuperar-email-error' : undefined}
                  {...formulario.register('email')}
                />
              </div>
              {errores.email && (
                <p
                  id="recuperar-email-error"
                  role="alert"
                  className="animate-aviso text-caption font-medium text-destructive"
                >
                  {errores.email.message}
                </p>
              )}
            </div>

            <div
              style={{ '--i': 3 } as CSSProperties}
              className="grid animate-fila gap-3 escalonado"
            >
              <Button
                type="submit"
                size="login"
                disabled={solicitar.isPending}
                data-testid="boton-recuperar"
                className="group/boton"
              >
                {solicitar.isPending ? (
                  <>
                    <LoaderCircle aria-hidden="true" className="animate-spin" />
                    Enviando…
                  </>
                ) : (
                  <>
                    Enviar enlace de recuperación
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
