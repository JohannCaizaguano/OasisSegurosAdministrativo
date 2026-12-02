import { cambiarContrasenaSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Check,
  CircleUserRound,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { CampoContrasena } from '@/components/CampoContrasena';
import { EtiquetaRol } from '@/components/EtiquetaRol';
import { ROL_EN_PALABRAS, iniciales } from '@/components/layout/cuenta';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useCambiarContrasena } from '@/features/auth/hooks';
import { evaluarContrasena, requisitosPendientes } from '@/features/auth/fuerza-contrasena';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';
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

/** Mensaje del API para el campo `actual`, si la validación señala ese campo. */
function mensajeDeActual(detalles: unknown): string | null {
  if (!Array.isArray(detalles)) {
    return null;
  }
  for (const issue of detalles as IssueValidacion[]) {
    if (
      Array.isArray(issue.path) &&
      issue.path[0] === 'actual' &&
      typeof issue.message === 'string'
    ) {
      return issue.message;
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

/** Fila de dato de solo lectura: icono en una casilla, el término y su valor. */
function Dato({
  icono: Icono,
  termino,
  children,
}: {
  icono: LucideIcon;
  termino: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 border-t border-border py-3 first:border-t-0 first:pt-0">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground"
      >
        <Icono className="size-[18px]" />
      </span>
      <div className="grid min-w-0 gap-0.5">
        <dt className="text-caption text-muted-foreground">{termino}</dt>
        <dd className="min-w-0 text-label font-semibold break-words">{children}</dd>
      </div>
    </div>
  );
}

/** Datos de la sesión, de solo lectura: los cambia un administrador desde el hub. */
function DatosCuenta() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const nombre = usuario?.nombre ?? 'Usuario';

  return (
    <Card className="animate-panel">
      <CardHeader className="flex-row items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-sidebar text-title font-bold text-sidebar-primary"
        >
          {iniciales(nombre)}
        </span>
        <div className="grid min-w-0 gap-1">
          <CardTitle>Datos de la cuenta</CardTitle>
          <CardDescription>
            {usuario ? `${ROL_EN_PALABRAS[usuario.rol]} de Oasis Seguros` : 'Sesión sin datos'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <dl data-testid="datos-cuenta" className="grid">
          <Dato icono={UserRound} termino="Nombre">
            {nombre}
          </Dato>
          <Dato icono={Mail} termino="Correo electrónico">
            {usuario?.email ?? '—'}
          </Dato>
          <Dato icono={ShieldCheck} termino="Rol">
            {usuario ? <EtiquetaRol rol={usuario.rol} /> : '—'}
          </Dato>
          <Dato icono={LogIn} termino="Último ingreso">
            <span className="text-muted-foreground">Todavía sin dato</span>
            <span className="block text-caption font-normal text-muted-foreground">
              Se mostrará cuando el sistema registre el último ingreso.
            </span>
          </Dato>
        </dl>
      </CardContent>
    </Card>
  );
}

/**
 * Mi cuenta del personal (DESIGN.md §Mi cuenta y sesiones): los datos de la sesión, de solo
 * lectura, y el cambio de contraseña con sus requisitos en vivo. La dirección `#contrasena` lleva
 * directo al formulario.
 */
export function MiCuentaPage() {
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
          const mensaje = error instanceof ApiError ? mensajeDeActual(error.details) : null;
          if (mensaje) {
            formulario.setError('actual', { message: mensaje }, { shouldFocus: true });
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
    <div className="grid gap-5">
      <Encabezado
        titulo="Mi cuenta"
        icono={CircleUserRound}
        descripcion="Sus datos de acceso y su contraseña; los datos de la cuenta los actualiza Oasis Seguros."
      />

      <div className="grid items-start gap-5 riel:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <DatosCuenta />

        <Card id="contrasena" className="animate-panel scroll-mt-24">
          <CardHeader className="flex-row items-center gap-4">
            <span
              aria-hidden="true"
              className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
            >
              <KeyRound className="size-6" />
            </span>
            <div className="grid min-w-0 gap-1">
              <CardTitle>Contraseña</CardTitle>
              <CardDescription>
                Al cambiarla se cerrarán sus otras sesiones. Mínimo 12 caracteres, con mayúscula,
                minúscula y un número.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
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
                {errores.actual && (
                  <p
                    id="actual-error"
                    role="alert"
                    className="text-caption font-medium text-destructive"
                  >
                    {errores.actual.message}
                  </p>
                )}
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
                {errores.nueva && (
                  <p
                    id="nueva-error"
                    role="alert"
                    className="text-caption font-medium text-destructive"
                  >
                    {errores.nueva.message}
                  </p>
                )}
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
                {errores.confirmacion && (
                  <p
                    id="confirmacion-error"
                    role="alert"
                    className="text-caption font-medium text-destructive"
                  >
                    {errores.confirmacion.message}
                  </p>
                )}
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
