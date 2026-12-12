import { loginSchema, type LoginInput } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Check,
  CircleAlert,
  Headset,
  Info,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import isologo from '@/assets/isologo-oasis.webp';
import fotoOasis from '@/assets/oasis.webp';
import { CampoContrasena } from '@/components/CampoContrasena';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';
import { cn } from '@/lib/utils';

import { useLogin } from '../hooks';

/** Bienvenida sobre la fotografía del oasis (DESIGN.md, signature) y formulario de 480 px. */
function Bienvenida() {
  // La foto se acerca de 1,06 a 1 una sola vez; con movimiento reducido el cambio es inmediato.
  const [fotoLista, setFotoLista] = useState(false);
  useEffect(() => {
    const cuadro = requestAnimationFrame(() => setFotoLista(true));
    return () => cancelAnimationFrame(cuadro);
  }, []);

  return (
    <section
      aria-label="Oasis Seguros"
      className="relative flex min-h-[340px] flex-[1_1_480px] flex-col items-center justify-center overflow-hidden bg-sidebar px-4 pt-8 pb-16 text-center sm:min-h-[480px] sm:px-6 min-[920px]:min-h-[560px] min-[920px]:justify-start min-[920px]:pt-[clamp(48px,10vh,120px)] min-[920px]:pb-16"
    >
      <img
        src={fotoOasis}
        alt=""
        width={960}
        height={960}
        draggable={false}
        className={cn(
          'absolute inset-0 size-full object-cover transition-transform duration-[1200ms] ease-out-fuerte',
          fotoLista ? 'scale-100' : 'scale-[1.06]',
        )}
      />
      <div aria-hidden="true" className="absolute inset-0 bg-[image:var(--velo-foto)]" />
      <div className="relative isolate flex max-w-[680px] flex-col items-center">
        <div
          aria-hidden="true"
          className="absolute -inset-x-[12%] top-[34%] -bottom-[36%] -z-10 bg-[image:var(--velo-texto)]"
        />
        <img
          src={isologo}
          alt="Oasis Seguros"
          width={236}
          height={236}
          draggable={false}
          className="aspect-square w-[104px] animate-pop [filter:var(--sombra-isologo)] sm:w-[clamp(150px,17vw,236px)]"
        />
        <p className="mt-4 animate-rise font-heading [animation-delay:450ms] text-display font-bold text-balance text-sidebar-foreground [text-shadow:var(--sombra-texto-foto)] sm:mt-[clamp(28px,5vh,56px)]">
          Bienvenido a Oasis Seguros
        </p>
        <p className="mt-3 animate-rise-tarde text-title [animation-delay:600ms] text-sidebar-foreground [text-shadow:var(--sombra-texto-foto)]">
          Sus pólizas, cuotas y recibos en un solo lugar.
        </p>
        <span
          aria-hidden="true"
          className="mt-5 h-[3px] w-20 animate-crecer-x rounded-full bg-[image:var(--gold-gradient)] [animation-delay:800ms]"
        />
      </div>
    </section>
  );
}

const PAUSA_EXITO_MS = 450;

function prefiereMenosMovimiento(): boolean {
  return (
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Un temblor corto y único del formulario ante un error; solo `transform`, nunca con movimiento reducido. */
function sacudir(elemento: Element | null) {
  if (!elemento || typeof elemento.animate !== 'function' || prefiereMenosMovimiento()) {
    return;
  }
  elemento.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(5px)' },
      { transform: 'translateX(-3px)' },
      { transform: 'translateX(2px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
  );
}

const CONFIANZA = [
  { icono: ShieldCheck, texto: 'Recibos verificables' },
  { icono: LockKeyhole, texto: 'Datos protegidos' },
  { icono: Headset, texto: 'Soporte de Oasis Seguros' },
];

export function LoginPage() {
  const motivoCierre = useAuthStore((estado) => estado.motivoCierre);
  const establecerSesion = useAuthStore((estado) => estado.establecerSesion);
  const login = useLogin();
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const [exito, setExito] = useState(false);

  const formulario = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const enviar = formulario.handleSubmit(
    (datos, evento) => {
      const formularioHtml = evento?.target instanceof Element ? evento.target : null;
      setErrorApi(null);
      login.mutate(datos, {
        onSuccess: (sesion) => {
          setExito(true);
          // El check se ve un instante antes de que la ruta cambie al panel.
          window.setTimeout(() => {
            establecerSesion(sesion);
            toast.success('Bienvenido a Oasis Seguros');
          }, PAUSA_EXITO_MS);
        },
        onError: (error) => {
          setErrorApi(error instanceof ApiError ? error.message : 'No fue posible iniciar sesión');
          sacudir(formularioHtml);
        },
      });
    },
    (_errores, evento) => sacudir(evento?.target instanceof Element ? evento.target : null),
  );

  const errores = formulario.formState.errors;
  const ocupado = login.isPending || exito;

  return (
    <div className="flex min-h-dvh flex-wrap bg-background">
      <Bienvenida />
      {/* Apilado (bajo 920 px), el formulario sube sobre la foto como una hoja y queda a la vista. */}
      <main className="relative z-10 -mt-6 grid flex-[1_1_440px] place-items-center rounded-t-xl bg-background px-4 pt-9 pb-11 min-[920px]:mt-0 min-[920px]:rounded-none min-[920px]:pt-11 min-[920px]:pb-20">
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
            <Label htmlFor="password">Contraseña</Label>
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
        <footer className="mt-7 grid w-full max-w-[480px] gap-1 border-t border-border pt-4 text-caption text-muted-foreground">
          <p>© 2026 Oasis Seguros · Quito, Ecuador</p>
          <p>Sus datos se usan solo para la gestión de pólizas, cuotas y recibos.</p>
        </footer>
      </main>
    </div>
  );
}
