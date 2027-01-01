import { loginSchema, type LoginInput, type LoginResponse } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  CircleCheck,
  Headset,
  Info,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';

import { CampoContrasena } from '@/components/CampoContrasena';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { esDesafioTotp } from '../api';
import { LayoutAuth } from '../components/LayoutAuth';
import { useLogin, useVerificarTotpLogin } from '../hooks';
import { sacudirFormulario } from '../sacudir';

const PAUSA_EXITO_MS = 450;

const CONFIANZA = [
  { icono: ShieldCheck, texto: 'Recibos verificables' },
  { icono: LockKeyhole, texto: 'Datos protegidos' },
  { icono: Headset, texto: 'Soporte de Oasis Seguros' },
];

const formularioTotpSchema = z.object({
  codigo: z.string().trim().min(6, 'Ingrese el código de verificación').max(32),
});

type FormularioTotpInput = z.infer<typeof formularioTotpSchema>;

export function LoginPage() {
  const ubicacion = useLocation();
  const avisoRecuperacion = (ubicacion.state as { avisoRecuperacion?: string } | null)
    ?.avisoRecuperacion;
  const motivoCierre = useAuthStore((estado) => estado.motivoCierre);
  const establecerSesion = useAuthStore((estado) => estado.establecerSesion);
  const login = useLogin();
  const verificarTotp = useVerificarTotpLogin();
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [desafioTotp, setDesafioTotp] = useState<string | null>(null);

  const formulario = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const formularioTotp = useForm<FormularioTotpInput>({
    resolver: zodResolver(formularioTotpSchema),
    defaultValues: { codigo: '' },
  });

  function completarIngreso(sesion: LoginResponse) {
    setExito(true);
    // El check se ve un instante antes de que la ruta cambie al panel.
    window.setTimeout(() => {
      establecerSesion(sesion);
      toast.success('Bienvenido a Oasis Seguros');
    }, PAUSA_EXITO_MS);
  }

  const enviar = formulario.handleSubmit(
    (datos, evento) => {
      const formularioHtml = evento?.target instanceof Element ? evento.target : null;
      setErrorApi(null);
      login.mutate(datos, {
        onSuccess: (respuesta) => {
          if (esDesafioTotp(respuesta)) {
            setDesafioTotp(respuesta.desafioTotp);
            formularioTotp.reset({ codigo: '' });
            return;
          }
          completarIngreso(respuesta);
        },
        onError: (error) => {
          setErrorApi(error instanceof ApiError ? error.message : 'No fue posible iniciar sesión');
          sacudirFormulario(formularioHtml);
        },
      });
    },
    (_errores, evento) =>
      sacudirFormulario(evento?.target instanceof Element ? evento.target : null),
  );

  const enviarTotp = formularioTotp.handleSubmit(
    (datos, evento) => {
      if (!desafioTotp) {
        return;
      }
      const formularioHtml = evento?.target instanceof Element ? evento.target : null;
      setErrorApi(null);
      verificarTotp.mutate(
        { desafioTotp, codigo: datos.codigo },
        {
          onSuccess: (sesion) => {
            completarIngreso(sesion);
          },
          onError: (error) => {
            setErrorApi(
              error instanceof ApiError ? error.message : 'No fue posible verificar el código',
            );
            sacudirFormulario(formularioHtml);
          },
        },
      );
    },
    (_errores, evento) =>
      sacudirFormulario(evento?.target instanceof Element ? evento.target : null),
  );

  const errores = formulario.formState.errors;
  const erroresTotp = formularioTotp.formState.errors;
  const ocupado = login.isPending || verificarTotp.isPending || exito;

  return (
    <LayoutAuth>
      {desafioTotp ? (
        <form
          className="flex w-full max-w-[480px] flex-col gap-5"
          onSubmit={enviarTotp}
          noValidate
          data-testid="formulario-totp-login"
        >
          <div
            style={{ '--i': 1 } as CSSProperties}
            className="flex animate-fila flex-col gap-2 escalonado"
          >
            <h1 className="text-display font-bold">Verificación en dos pasos</h1>
            <p className="text-base text-muted-foreground">
              Ingrese el código de 6 dígitos de su aplicación de autenticación o uno de sus códigos
              de recuperación.
            </p>
          </div>

          {errorApi && (
            <p
              role="alert"
              data-testid="error-totp-login"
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
            <Label htmlFor="codigo-totp-login">Código de verificación</Label>
            <Input
              id="codigo-totp-login"
              type="text"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              placeholder="000000 o XXXX-XXXX"
              className="cifra h-[60px] text-center font-heading text-[26px] tracking-[0.25em] placeholder:font-sans placeholder:text-base placeholder:tracking-normal"
              aria-invalid={erroresTotp.codigo ? true : undefined}
              aria-describedby={
                erroresTotp.codigo
                  ? 'codigo-totp-login-ayuda codigo-totp-login-error'
                  : 'codigo-totp-login-ayuda'
              }
              {...formularioTotp.register('codigo')}
            />
            <p id="codigo-totp-login-ayuda" className="text-caption text-muted-foreground">
              Puede usar un código de 6 dígitos o un código de recuperación en formato XXXX-XXXX.
            </p>
            {erroresTotp.codigo && (
              <p
                id="codigo-totp-login-error"
                role="alert"
                className="animate-aviso text-caption font-medium text-destructive"
              >
                {erroresTotp.codigo.message}
              </p>
            )}
          </div>

          <div style={{ '--i': 3 } as CSSProperties} className="grid animate-fila gap-3 escalonado">
            <Button
              type="submit"
              size="login"
              disabled={ocupado}
              aria-live="polite"
              data-testid="boton-verificar-totp"
              className="group/boton disabled:opacity-100"
            >
              {exito ? (
                <>
                  <Check aria-hidden="true" className="animate-menu" />
                  Listo
                </>
              ) : verificarTotp.isPending ? (
                <>
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                  Verificando…
                </>
              ) : (
                <>
                  Verificar código
                  <ArrowRight
                    aria-hidden="true"
                    className="transition-transform duration-150 group-hover/boton:translate-x-0.5"
                  />
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="quiet"
              disabled={ocupado}
              onClick={() => {
                setDesafioTotp(null);
                setErrorApi(null);
                formularioTotp.reset({ codigo: '' });
              }}
            >
              <ArrowLeft aria-hidden="true" />
              Volver al inicio de sesión
            </Button>
          </div>
        </form>
      ) : (
        <form
          className="flex w-full max-w-[480px] flex-col gap-5"
          onSubmit={enviar}
          noValidate
          data-testid="formulario-login"
        >
          <div
            style={{ '--i': 1 } as CSSProperties}
            className="flex animate-fila flex-col gap-2 escalonado"
          >
            <h1 className="text-display font-bold">Iniciar sesión</h1>
            <p className="text-base text-muted-foreground">
              Personal de Oasis Seguros y clientes asegurados.
            </p>
          </div>

          {avisoRecuperacion && (
            <p
              role="status"
              data-testid="aviso-recuperacion"
              className="flex animate-aviso items-start gap-2.5 rounded-md bg-estado-exito-fondo px-3.5 py-3 font-medium text-estado-exito"
            >
              <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              {avisoRecuperacion}
            </p>
          )}

          {motivoCierre && (
            <p
              role="status"
              data-testid="aviso-cierre"
              className="flex animate-aviso items-start gap-2.5 rounded-md bg-estado-proceso-fondo px-3.5 py-3 text-estado-proceso"
            >
              <Info className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              {motivoCierre === 'inactividad'
                ? 'Su sesión se cerró por inactividad.'
                : 'Su sesión se cerró. Inicie sesión de nuevo.'}
            </p>
          )}

          {errorApi && (
            <p
              role="alert"
              data-testid="error-login"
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
            <Label htmlFor="email">Correo electrónico</Label>
            <div className="group relative">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground group-hover:text-foreground"
              />
              <Input
                id="email"
                type="email"
                autoComplete="username"
                inputMode="email"
                placeholder="nombre@correo.ec"
                className="h-[54px] pl-12 focus-visible:pl-[47px] aria-invalid:pl-[47px]"
                aria-invalid={errores.email ? true : undefined}
                aria-describedby={errores.email ? 'email-error' : undefined}
                {...formulario.register('email')}
              />
            </div>
            {errores.email && (
              <p
                id="email-error"
                role="alert"
                className="animate-aviso text-caption font-medium text-destructive"
              >
                {errores.email.message}
              </p>
            )}
          </div>
          <div
            style={{ '--i': 3 } as CSSProperties}
            className="flex animate-fila flex-col gap-1.5 escalonado"
          >
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password">Contraseña</Label>
              <Link
                viewTransition
                to="/recuperar"
                className="text-caption font-semibold text-link underline underline-offset-3 hover:decoration-2"
              >
                ¿Olvidó su contraseña?
              </Link>
            </div>
            <div className="group relative">
              <LockKeyhole
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground group-hover:text-foreground"
              />
              <CampoContrasena
                id="password"
                autoComplete="current-password"
                className="h-[54px] pl-12 focus-visible:pl-[47px] aria-invalid:pl-[47px]"
                aria-invalid={errores.password ? true : undefined}
                aria-describedby={errores.password ? 'password-error' : undefined}
                {...formulario.register('password')}
              />
            </div>
            {errores.password && (
              <p
                id="password-error"
                role="alert"
                className="animate-aviso text-caption font-medium text-destructive"
              >
                {errores.password.message}
              </p>
            )}
          </div>
          <div style={{ '--i': 4 } as CSSProperties} className="grid animate-fila gap-3 escalonado">
            <Button
              type="submit"
              size="login"
              disabled={ocupado}
              aria-live="polite"
              data-testid="boton-login"
              className="group/boton disabled:opacity-100"
            >
              {exito ? (
                <>
                  <Check aria-hidden="true" className="animate-menu" />
                  Listo
                </>
              ) : login.isPending ? (
                <>
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                  Ingresando…
                </>
              ) : (
                <>
                  Ingresar
                  <ArrowRight
                    aria-hidden="true"
                    className="transition-transform duration-150 group-hover/boton:translate-x-0.5"
                  />
                </>
              )}
            </Button>
            <p className="text-caption text-muted-foreground">
              Después de 5 intentos fallidos en un minuto deberá esperar antes de volver a
              intentarlo. ¿Problemas para ingresar? Comuníquese con el administrador de Oasis
              Seguros.
            </p>
          </div>

          <ul
            style={{ '--i': 5 } as CSSProperties}
            aria-label="Por qué confiar en Oasis Seguros"
            className="grid animate-fila grid-cols-3 gap-2 border-t border-border pt-5 escalonado"
          >
            {CONFIANZA.map(({ icono: Icono, texto }) => (
              <li
                key={texto}
                className="flex flex-col items-center gap-2 text-center text-caption leading-tight text-muted-foreground sm:flex-row sm:text-left"
              >
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground"
                >
                  <Icono className="size-[18px]" />
                </span>
                {texto}
              </li>
            ))}
          </ul>
        </form>
      )}
    </LayoutAuth>
  );
}
