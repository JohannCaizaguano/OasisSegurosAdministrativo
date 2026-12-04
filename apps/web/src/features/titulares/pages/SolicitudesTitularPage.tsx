import type { SolicitudTitular } from '@oasis/shared';
import { ClipboardList, Download } from 'lucide-react';
import { useState } from 'react';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/lib/auth-store';

import { AnonimizarSolicitudDialog } from '../components/AnonimizarSolicitudDialog';
import { FilaSolicitud } from '../components/FilaSolicitud';
import { ResolverSolicitudDialog } from '../components/ResolverSolicitudDialog';
import { useDescargarExportacion, useSolicitudes } from '../hooks';

/** HU-53 (D12 y D13): las solicitudes del titular ordenadas por su vencimiento. */
export function SolicitudesTitularPage() {
  const consulta = useSolicitudes();
  const descargar = useDescargarExportacion();
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');
  const [resolviendo, setResolviendo] = useState<SolicitudTitular | null>(null);
  const [anonimizando, setAnonimizando] = useState<SolicitudTitular | null>(null);

  const solicitudes = consulta.data?.data ?? [];
  const pendientes = solicitudes
    .filter((solicitud) => solicitud.estado === 'PENDIENTE')
    .sort((a, b) => a.venceEn.localeCompare(b.venceEn));
  const resueltas = solicitudes
    .filter((solicitud) => solicitud.estado !== 'PENDIENTE')
    .sort((a, b) => (b.resueltaEn ?? '').localeCompare(a.resueltaEn ?? ''));

  function acciones(solicitud: SolicitudTitular) {
    if (solicitud.estado === 'PENDIENTE') {
      if (solicitud.tipo === 'ELIMINACION') {
        return esAdmin ? (
          <Button type="button" variant="danger-outline" onClick={() => setAnonimizando(solicitud)}>
            Anonimizar
          </Button>
        ) : (
          <span className="text-caption text-muted-foreground">
            Solo el administrador puede eliminarla.
          </span>
        );
      }
      return (
        <Button type="button" variant="secondary" onClick={() => setResolviendo(solicitud)}>
          Marcar resuelta
        </Button>
      );
    }
    if (solicitud.estado === 'RESUELTA' && solicitud.tipo === 'ACCESO') {
      const descargando = descargar.isPending && descargar.variables === solicitud.id;
      return (
        <Button
          type="button"
          variant="secondary"
          disabled={descargar.isPending}
          onClick={() => descargar.mutate(solicitud.id)}
        >
          <Download aria-hidden="true" />
          {descargando ? 'Descargando…' : 'Descargar datos'}
        </Button>
      );
    }
    return null;
  }

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Solicitudes del titular"
        icono={ClipboardList}
        descripcion="Los pedidos de acceso, rectificación y eliminación de datos, con el plazo para responderlos."
      />

      {consulta.isLoading ? (
        <Card>
          <CardContent className="pt-5">
            <EsqueletoTabla filas={4} />
          </CardContent>
        </Card>
      ) : consulta.isError ? (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : (
        <>
          <Card>
            <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
              <CardTitle>Pendientes</CardTitle>
              <span className="text-caption text-muted-foreground">
                {pendientes.length} {pendientes.length === 1 ? 'solicitud' : 'solicitudes'}
              </span>
            </CardHeader>
            <CardContent>
              {pendientes.length === 0 ? (
                <AvisoVacio descripcion="Cuando el titular pida acceder a sus datos, corregirlos o eliminarlos, aparecerá aquí con su plazo.">
                  No hay solicitudes pendientes
                </AvisoVacio>
              ) : (
                <ul
                  aria-label="Solicitudes pendientes"
                  className="m-0 list-none divide-y divide-border p-0"
                >
                  {pendientes.map((solicitud) => (
                    <FilaSolicitud
                      key={solicitud.id}
                      solicitud={solicitud}
                      acciones={acciones(solicitud)}
                    />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
              <CardTitle>Resueltas</CardTitle>
              <span className="text-caption text-muted-foreground">
                {resueltas.length} {resueltas.length === 1 ? 'solicitud' : 'solicitudes'}
              </span>
            </CardHeader>
            <CardContent>
              {resueltas.length === 0 ? (
                <AvisoVacio descripcion="Las solicitudes ya respondidas quedan aquí como historial.">
                  Sin solicitudes resueltas
                </AvisoVacio>
              ) : (
                <ul
                  aria-label="Solicitudes resueltas"
                  className="m-0 list-none divide-y divide-border p-0"
                >
                  {resueltas.map((solicitud) => (
                    <FilaSolicitud
                      key={solicitud.id}
                      solicitud={solicitud}
                      acciones={acciones(solicitud)}
                    />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {resolviendo ? (
        <ResolverSolicitudDialog
          solicitud={resolviendo}
          abierto
          alCambiarAbierto={(abierto) => {
            if (!abierto) setResolviendo(null);
          }}
        />
      ) : null}

      {anonimizando ? (
        <AnonimizarSolicitudDialog
          solicitud={anonimizando}
          abierto
          alCambiarAbierto={(abierto) => {
            if (!abierto) setAnonimizando(null);
          }}
        />
      ) : null}
    </div>
  );
}
