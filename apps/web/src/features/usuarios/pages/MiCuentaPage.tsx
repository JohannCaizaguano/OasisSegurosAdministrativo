import {
  actualizarMiPerfilPersonalSchema,
  type ActualizarMiPerfilPersonalInput,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Briefcase,
  CircleUserRound,
  KeyRound,
  LogIn,
  Mail,
  Pencil,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { toast } from 'sonner';

import { EtiquetaRol } from '@/components/EtiquetaRol';
import { ROL_EN_PALABRAS, iniciales } from '@/components/layout/cuenta';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormularioContrasena } from '@/features/auth/components/FormularioContrasena';
import { SegundoFactorCard } from '@/features/auth/components/SegundoFactorCard';
import { SesionesActivasCard } from '@/features/auth/components/SesionesActivasCard';
import { useActualizarMiPerfil } from '@/features/auth/hooks';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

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
    // El icono va absoluto: el grupo del <dl> solo puede contener dt y dd (axe).
    <div className="grid min-w-0 gap-0.5 border-t border-border py-3 first:border-t-0 first:pt-0">
      <dt className="relative pl-12 text-caption text-muted-foreground">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 grid size-9 place-items-center rounded-md bg-secondary text-muted-foreground"
        >
          <Icono className="size-[18px]" />
        </span>
        {termino}
      </dt>
      <dd className="min-w-0 pl-12 text-label font-semibold break-words">{children}</dd>
    </div>
  );
}

/** Datos de la sesión, mostrando el cargo solo cuando existe. */
function DatosCuenta() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const nombre = usuario?.nombre ?? 'Usuario';
  const cargo = usuario?.cargo?.trim() || null;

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
          {cargo ? (
            <Dato icono={Briefcase} termino="Cargo">
              {cargo}
            </Dato>
          ) : null}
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

interface DatosPerfilFormulario {
  nombre: string;
  cargo?: string;
}

/** Edición de nombre y cargo propios contra `PATCH /auth/mi-perfil`. */
function FormularioMiPerfil() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const actualizar = useActualizarMiPerfil();
  const formulario = useForm<DatosPerfilFormulario>({
    resolver: zodResolver(actualizarMiPerfilPersonalSchema) as Resolver<DatosPerfilFormulario>,
    values: {
      nombre: usuario?.nombre ?? '',
      cargo: usuario?.cargo ?? '',
    },
  });
  const errores = formulario.formState.errors;

  return (
    <Card className="animate-panel">
      <CardHeader className="flex-row items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
        >
          <Pencil className="size-5" />
        </span>
        <div className="grid min-w-0 gap-1">
          <CardTitle>Editar mis datos</CardTitle>
          <CardDescription>
            Actualice su nombre visible y su cargo en Oasis Seguros.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={formulario.handleSubmit((datos) => {
            const payload: ActualizarMiPerfilPersonalInput = {
              nombre: datos.nombre.trim(),
              cargo: datos.cargo?.trim() || null,
            };
            actualizar.mutate(payload, {
              onError: (error) => {
                const detalle =
                  error instanceof ApiError
                    ? (error.details as { campo?: string } | undefined)
                    : undefined;
                if (detalle?.campo === 'nombre' || detalle?.campo === 'cargo') {
                  formulario.setError(detalle.campo, {
                    message: error instanceof Error ? error.message : 'Valor inválido',
                  });
                  return;
                }
                toast.error(
                  error instanceof ApiError ? error.message : 'No fue posible actualizar sus datos',
                );
              },
            });
          })}
        >
          <div className="grid gap-2">
            <Label htmlFor="perfil-nombre">Nombre</Label>
            <Input
              id="perfil-nombre"
              aria-invalid={errores.nombre ? true : undefined}
              aria-describedby={errores.nombre ? 'perfil-nombre-error' : undefined}
              {...formulario.register('nombre')}
            />
            {errores.nombre && (
              <p
                id="perfil-nombre-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.nombre.message}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="perfil-cargo">Cargo</Label>
            <Input
              id="perfil-cargo"
              maxLength={60}
              aria-invalid={errores.cargo ? true : undefined}
              aria-describedby={['perfil-cargo-ayuda', errores.cargo && 'perfil-cargo-error']
                .filter(Boolean)
                .join(' ')}
              {...formulario.register('cargo')}
            />
            <p id="perfil-cargo-ayuda" className="text-caption text-muted-foreground">
              Opcional. Hasta 60 caracteres.
            </p>
            {errores.cargo && (
              <p
                id="perfil-cargo-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.cargo.message}
              </p>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={actualizar.isPending}>
              {actualizar.isPending ? 'Guardando…' : 'Guardar datos'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/**
 * Mi cuenta del personal (DESIGN.md §Mi cuenta y sesiones): datos de la sesión, edición de perfil
 * propio, cambio de contraseña y sesiones activas. La dirección `#contrasena` lleva directo al
 * formulario de contraseña.
 */
export function MiCuentaPage() {
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mi cuenta"
        icono={CircleUserRound}
        descripcion="Sus datos de acceso, contraseña y sesiones activas."
      />

      <div className="grid items-start gap-5 riel:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <DatosCuenta />
          <FormularioMiPerfil />
        </div>

        <div className="grid gap-5">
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
              <FormularioContrasena />
            </CardContent>
          </Card>

          {esAdmin ? <SegundoFactorCard /> : null}

          <SesionesActivasCard />
        </div>
      </div>
    </div>
  );
}
