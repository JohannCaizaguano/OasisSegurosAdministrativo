import { Laptop, LogOut, MonitorSmartphone } from 'lucide-react';
import { toast } from 'sonner';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { formatearFecha } from '@/lib/format';

import { useCerrarOtrasSesiones, useCerrarSesionActiva, useSesionesActivas } from '../hooks';

/** Sesiones activas de la cuenta con opción de cerrar dispositivos remotos. */
export function SesionesActivasCard() {
  const consulta = useSesionesActivas();
  const cerrarUna = useCerrarSesionActiva();
  const cerrarOtras = useCerrarOtrasSesiones();

  const sesiones = consulta.data ?? [];
  const tieneRemotas = sesiones.some((sesion) => !sesion.esActual);

  function mostrarError(error: unknown) {
    toast.error(error instanceof ApiError ? error.message : 'No fue posible cerrar la sesión');
  }

  return (
    <Card className="animate-panel min-w-0">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
          >
            <MonitorSmartphone className="size-6" />
          </span>
          <div className="grid min-w-0 gap-1">
            <CardTitle>Sesiones activas</CardTitle>
            <CardDescription>Dispositivos donde su cuenta tiene sesión iniciada.</CardDescription>
          </div>
        </div>
        {tieneRemotas ? (
          <Button
            type="button"
            variant="danger-outline"
            size="sm"
            disabled={cerrarOtras.isPending || cerrarUna.isPending}
            onClick={() => cerrarOtras.mutate(undefined, { onError: mostrarError })}
          >
            <LogOut aria-hidden="true" />
            {cerrarOtras.isPending ? 'Cerrando…' : 'Cerrar todas las demás sesiones'}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        {consulta.isLoading ? (
          <div className="grid gap-3" aria-hidden="true">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : sesiones.length === 0 ? (
          <AvisoVacio descripcion="No se encontraron sesiones registradas para esta cuenta.">
            Sin sesiones activas
          </AvisoVacio>
        ) : (
          <ul aria-label="Sesiones activas" className="m-0 list-none divide-y divide-border p-0">
            {sesiones.map((sesion) => {
              const dispositivo = sesion.dispositivo || 'Dispositivo desconocido';
              const cerrandoEsta = cerrarUna.isPending && cerrarUna.variables === sesion.sid;
              return (
                <li
                  key={sesion.sid}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground"
                    >
                      <Laptop className="size-4" />
                    </span>
                    <div className="grid min-w-0 gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-label font-semibold break-words">{dispositivo}</span>
                        {sesion.esActual ? (
                          <span className="inline-flex items-center rounded-full bg-estado-exito-fondo px-2.5 py-0.5 text-caption font-semibold text-estado-exito">
                            Sesión actual
                          </span>
                        ) : null}
                      </div>
                      <p className="text-caption text-muted-foreground">
                        <span className="cifra">{sesion.ipRed || 'IP no disponible'}</span>
                        {' · Última actividad: '}
                        <span className="cifra">{formatearFecha(sesion.ultimaActividadEn)}</span>
                      </p>
                    </div>
                  </div>
                  {sesion.esActual ? null : (
                    <Button
                      type="button"
                      variant="danger-outline"
                      size="sm"
                      disabled={cerrarUna.isPending || cerrarOtras.isPending}
                      aria-label={`Cerrar sesión en ${dispositivo}`}
                      onClick={() => cerrarUna.mutate(sesion.sid, { onError: mostrarError })}
                    >
                      {cerrandoEsta ? 'Cerrando…' : 'Cerrar'}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
