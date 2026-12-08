import type { SolicitudTitular } from '@oasis/shared';
import { ESTADOS_SOLICITUD_TITULAR, TIPOS_SOLICITUD_TITULAR } from '@oasis/shared';
import { ClipboardList, Download } from 'lucide-react';
import { useId, useState } from 'react';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { BarraFiltros } from '@/components/BarraFiltros';
import { CampoBusqueda } from '@/components/CampoBusqueda';
import { Paginacion } from '@/components/Paginacion';
import { Encabezado } from '@/components/layout/Encabezado';
import { presentacionDe } from '@/components/estados';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { CLASES_CAMPO } from '@/components/ui/input';
import { useAuthStore } from '@/lib/auth-store';
import { useDebounce } from '@/lib/use-debounce';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { cn } from '@/lib/utils';

import { AnonimizarSolicitudDialog } from '../components/AnonimizarSolicitudDialog';
import { FilaSolicitud } from '../components/FilaSolicitud';
import { ResolverSolicitudDialog } from '../components/ResolverSolicitudDialog';
import { ETIQUETAS_TIPO } from '../etiquetas';
import { useDescargarExportacion, useSolicitudes } from '../hooks';

const PAGE_SIZE = 8;
const TODOS = 'TODOS';

type ClaveFiltro = 'page' | 'tipo' | 'estado' | 'q';

/** HU-53 y HU-81: las solicitudes del titular, paginadas y filtradas desde la URL. */
export function SolicitudesTitularPage() {
  const filtrosUrl = useFiltrosEnUrl<ClaveFiltro>();
  const idTipo = useId();
  const idEstado = useId();

  const tipo = TIPOS_SOLICITUD_TITULAR.find((valor) => valor === filtrosUrl.leer('tipo'));
  const estado = ESTADOS_SOLICITUD_TITULAR.find((valor) => valor === filtrosUrl.leer('estado'));
  const q = filtrosUrl.leer('q') ?? '';
  // El campo escribe la URL en cada tecla; el servidor solo se consulta al pausar (m7).
  const qDiferida = useDebounce(q.trim());
  const pagina = Number(filtrosUrl.leer('page')) || 1;

  const consulta = useSolicitudes({
    page: pagina,
    pageSize: PAGE_SIZE,
    tipo,
    estado,
    q: qDiferida || undefined,
  });
  const descargar = useDescargarExportacion();
  const esAdmin = useAuthStore((estadoSesion) => estadoSesion.usuario?.rol === 'ADMIN');
  const [resolviendo, setResolviendo] = useState<SolicitudTitular | null>(null);
  const [anonimizando, setAnonimizando] = useState<SolicitudTitular | null>(null);

  const solicitudes = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const filtrosActivos = [tipo, estado, q].filter(Boolean).length;

  function filtrar(cambios: Partial<Record<ClaveFiltro, string | undefined>>) {
    filtrosUrl.cambiar(cambios);
  }

  function limpiarFiltros() {
    filtrosUrl.limpiar();
  }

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

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <BarraFiltros
            conteo={
              <p className="text-label font-semibold" data-testid="conteo-solicitudes">
                {meta
                  ? `${meta.total} ${meta.total === 1 ? 'solicitud' : 'solicitudes'}`
                  : 'Solicitudes'}
              </p>
            }
            buscador={
              <CampoBusqueda
                id="buscar-solicitudes"
                aria-label="Buscar solicitudes"
                value={q}
                placeholder="Buscar por cliente…"
                onChange={(evento) => filtrar({ q: evento.target.value, page: undefined })}
              />
            }
            activos={filtrosActivos}
            hayFiltros={filtrosActivos > 0}
            resultados={meta?.total}
            alLimpiar={limpiarFiltros}
          >
            <div className="grid gap-1.5">
              <label htmlFor={idTipo} className="text-label font-semibold">
                Tipo
              </label>
              <select
                id={idTipo}
                value={tipo ?? TODOS}
                onChange={(evento) =>
                  filtrar({
                    tipo: evento.target.value === TODOS ? undefined : evento.target.value,
                    page: undefined,
                  })
                }
                className={cn(CLASES_CAMPO, 'pr-3')}
              >
                <option value={TODOS}>Todos los tipos</option>
                {TIPOS_SOLICITUD_TITULAR.map((valor) => (
                  <option key={valor} value={valor}>
                    {ETIQUETAS_TIPO[valor]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <label htmlFor={idEstado} className="text-label font-semibold">
                Estado
              </label>
              <select
                id={idEstado}
                value={estado ?? TODOS}
                onChange={(evento) =>
                  filtrar({
                    estado: evento.target.value === TODOS ? undefined : evento.target.value,
                    page: undefined,
                  })
                }
                className={cn(CLASES_CAMPO, 'pr-3')}
              >
                <option value={TODOS}>Todos los estados</option>
                {ESTADOS_SOLICITUD_TITULAR.map((valor) => (
                  <option key={valor} value={valor}>
                    {presentacionDe('solicitud', valor).texto}
                  </option>
                ))}
              </select>
            </div>
          </BarraFiltros>
        </CardHeader>
        <CardContent>
          {consulta.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : solicitudes.length === 0 ? (
            <AvisoVacio
              descripcion={
                filtrosActivos > 0
                  ? 'Pruebe con otro tipo, otro estado u otro cliente.'
                  : 'Cuando el titular pida acceder a sus datos, corregirlos o eliminarlos, aparecerá aquí con su plazo.'
              }
              accion={
                filtrosActivos > 0 ? (
                  <Button type="button" variant="secondary" size="sm" onClick={limpiarFiltros}>
                    Quitar filtros
                  </Button>
                ) : undefined
              }
            >
              No hay solicitudes con estos filtros
            </AvisoVacio>
          ) : (
            <ul
              aria-label="Solicitudes del titular"
              className="m-0 list-none divide-y divide-border p-0"
            >
              {solicitudes.map((solicitud) => (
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

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={meta.page}
          pageSize={PAGE_SIZE}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={(destino) => filtrar({ page: String(destino) })}
        />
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
