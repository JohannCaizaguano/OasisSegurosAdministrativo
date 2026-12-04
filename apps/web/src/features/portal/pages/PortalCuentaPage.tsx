import { Link } from 'react-router-dom';

import { AvisoError } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { ROL_EN_PALABRAS } from '@/components/layout/cuenta';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FormularioContrasena } from '@/features/auth/components/FormularioContrasena';
import { useSesionActual } from '@/features/auth/hooks';
import { formatearSoloFecha } from '@/lib/format';

/** `/portal/cuenta` (D19): los datos del cliente, su contraseña y la política aceptada. */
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
        descripcion="Sus datos de acceso y la política de tratamiento de datos que aceptó."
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
            Para cambiar su nombre o su correo, comuníquese con Oasis Seguros.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cambiar contraseña</CardTitle>
        </CardHeader>
        <CardContent>
          <FormularioContrasena />
        </CardContent>
      </Card>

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
