import {
  actualizarMiContactoClienteSchema,
  type ActualizarMiContactoClienteInput,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type Resolver } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { AvisoError } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { ROL_EN_PALABRAS } from '@/components/layout/cuenta';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { FormularioContrasena } from '@/features/auth/components/FormularioContrasena';
import { SesionesActivasCard } from '@/features/auth/components/SesionesActivasCard';
import { useSesionActual } from '@/features/auth/hooks';
import { ApiError } from '@/lib/api-client';
import { formatearSoloFecha } from '@/lib/format';

import { useActualizarMiContactoPortal } from '../hooks';

interface DatosContactoFormulario {
  email: string;
  telefono: string;
  direccion?: string;
}

function FormularioContactoCliente({ emailInicial }: { emailInicial: string }) {
  const actualizar = useActualizarMiContactoPortal();
  const formulario = useForm<DatosContactoFormulario>({
    resolver: zodResolver(actualizarMiContactoClienteSchema) as Resolver<DatosContactoFormulario>,
    defaultValues: {
      email: emailInicial,
      telefono: '',
      direccion: '',
    },
  });
  const errores = formulario.formState.errors;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mis datos de contacto</CardTitle>
        <CardDescription>
          Mantenga actualizados su correo, teléfono y dirección para recibir sus recibos y avisos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={formulario.handleSubmit((datos) => {
            const payload: ActualizarMiContactoClienteInput = {
              email: datos.email.trim().toLowerCase(),
              telefono: datos.telefono.trim(),
              direccion: datos.direccion?.trim() || null,
            };
            actualizar.mutate(payload, {
              onError: (error) => {
                const detalle =
                  error instanceof ApiError
                    ? (error.details as { campo?: string } | undefined)
                    : undefined;
                if (
                  detalle?.campo === 'email' ||
                  detalle?.campo === 'telefono' ||
                  detalle?.campo === 'direccion'
                ) {
                  formulario.setError(detalle.campo, {
                    message: error instanceof Error ? error.message : 'Valor inválido',
                  });
                  return;
                }
                toast.error(
                  error instanceof ApiError
                    ? error.message
                    : 'No fue posible actualizar sus datos de contacto',
                );
              },
            });
          })}
        >
          <div className="grid gap-2">
            <Label htmlFor="contacto-email">Correo electrónico</Label>
            <Input
              id="contacto-email"
              type="email"
              autoComplete="email"
              aria-invalid={errores.email ? true : undefined}
              aria-describedby={errores.email ? 'contacto-email-error' : undefined}
              {...formulario.register('email')}
            />
            {errores.email && (
              <p
                id="contacto-email-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.email.message}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="contacto-telefono">Teléfono</Label>
            <Input
              id="contacto-telefono"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-invalid={errores.telefono ? true : undefined}
              aria-describedby={[
                'contacto-telefono-ayuda',
                errores.telefono && 'contacto-telefono-error',
              ]
                .filter(Boolean)
                .join(' ')}
              {...formulario.register('telefono')}
            />
            <p id="contacto-telefono-ayuda" className="text-caption text-muted-foreground">
              Celular o convencional, entre 7 y 20 caracteres.
            </p>
            {errores.telefono && (
              <p
                id="contacto-telefono-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.telefono.message}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="contacto-direccion">Dirección</Label>
            <Input
              id="contacto-direccion"
              maxLength={250}
              autoComplete="street-address"
              aria-invalid={errores.direccion ? true : undefined}
              aria-describedby={[
                'contacto-direccion-ayuda',
                errores.direccion && 'contacto-direccion-error',
              ]
                .filter(Boolean)
                .join(' ')}
              {...formulario.register('direccion')}
            />
            <p id="contacto-direccion-ayuda" className="text-caption text-muted-foreground">
              Opcional. Hasta 250 caracteres.
            </p>
            {errores.direccion && (
              <p
                id="contacto-direccion-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.direccion.message}
              </p>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={actualizar.isPending}>
              {actualizar.isPending ? 'Guardando…' : 'Guardar contacto'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** `/portal/cuenta` (D19): los datos del cliente, contacto, contraseña, sesiones y política. */
export function PortalCuentaPage() {
  const consulta = useSesionActual();

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-44 w-full rounded-lg" />
      </div>
    );
  }

  if (!consulta.data) {
    return (
      <div className="grid gap-4">
        <Encabezado titulo="Mi cuenta" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  const sesion = consulta.data;

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mi cuenta"
        descripcion="Sus datos de acceso, contacto, sesiones activas y política de tratamiento de datos."
      />

      <Card>
        <CardHeader>
          <CardTitle>Mis datos</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-label sm:grid-cols-2">
            <div className="grid gap-0.5">
              <dt className="text-caption text-muted-foreground">Nombre</dt>
              <dd className="font-semibold">{sesion.nombre}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-caption text-muted-foreground">Correo</dt>
              <dd className="break-all font-semibold">{sesion.email}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-caption text-muted-foreground">Rol</dt>
              <dd className="font-semibold">{ROL_EN_PALABRAS[sesion.rol]}</dd>
            </div>
          </dl>
          <p className="mt-4 text-caption text-muted-foreground">
            Para cambiar su nombre o identificación, comuníquese con Oasis Seguros.
          </p>
        </CardContent>
      </Card>

      <FormularioContactoCliente emailInicial={sesion.email} />

      <Card id="contrasena" className="scroll-mt-24">
        <CardHeader>
          <CardTitle>Cambiar contraseña</CardTitle>
        </CardHeader>
        <CardContent>
          <FormularioContrasena />
        </CardContent>
      </Card>

      <SesionesActivasCard />

      <Card>
        <CardHeader>
          <CardTitle>Política de datos personales</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {sesion.politicaAceptadaEn ? (
            <p className="text-label">
              {`Aceptada el ${formatearSoloFecha(sesion.politicaAceptadaEn)}`}
            </p>
          ) : (
            <p className="text-label text-estado-aviso">Todavía no ha aceptado la política.</p>
          )}
          <Link
            viewTransition
            to="/politica"
            className="inline-flex min-h-control w-fit items-center text-label font-semibold text-link underline underline-offset-3"
          >
            Ver la política
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
