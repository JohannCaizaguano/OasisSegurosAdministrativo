import type {
  EstadoServicio,
  EstadoServicioSistema,
  EstadoTarea,
  EstadoTareaSistema,
} from '@oasis/shared';
import { Activity, CircleCheck, CircleX, Play, TriangleAlert, type LucideIcon } from 'lucide-react';

import { AvisoError, EsqueletoTabla } from '@/components/DataState';
import { CLASES_TONO, type Tono } from '@/components/estados';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFechaHoraEcuador } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useEjecutarTareaSistema, useEstadoSistema } from './hooks';

/** The Three Signals Rule: cada estado de servicio lleva texto e icono, no solo color. */
const SERVICIO: Record<EstadoServicioSistema, { texto: string; tono: Tono; icono: LucideIcon }> = {
  OK: { texto: 'Operativo', tono: 'exito', icono: CircleCheck },
  DEGRADADO: { texto: 'Degradado', tono: 'aviso', icono: TriangleAlert },
  CAIDO: { texto: 'Caído', tono: 'error', icono: CircleX },
};

const ESTADO_TAREA: Record<EstadoTareaSistema, string> = {
  OK: 'Correcta',
  ERROR: 'Con error',
  SIN_EJECUCION: 'Sin ejecutar',
};

function InsigniaServicio({ estado }: { estado: EstadoServicioSistema }) {
  const { texto, tono, icono: Icono } = SERVICIO[estado];
  return (
    <span
      data-estado={estado}
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-full py-1 pr-[11px] pl-2 text-caption leading-none font-semibold whitespace-nowrap',
        CLASES_TONO[tono],
      )}
    >
      <Icono aria-hidden="true" className="size-3.5 shrink-0" />
      {texto}
    </span>
  );
}

function Servicio({ servicio }: { servicio: EstadoServicio }) {
  // `latenciaMs: null` solo es «Sin respuesta» cuando el servicio está caído; el worker que late
  // no mide latencia de petición.
  const latencia =
    servicio.latenciaMs !== null
      ? `${servicio.latenciaMs} ms`
      : servicio.estado === 'CAIDO'
        ? 'Sin respuesta'
        : 'Activo';
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border py-3 first:border-t-0">
      <span className="grid min-w-0 gap-0.5">
        <span className="text-label font-semibold">{servicio.nombre}</span>
        <span className="cifra text-caption break-words text-muted-foreground">
          {latencia}
          {servicio.detalle ? ` · ${servicio.detalle}` : null}
        </span>
      </span>
      <InsigniaServicio estado={servicio.estado} />
    </li>
  );
}

function Tarea({ tarea, puedeEjecutar }: { tarea: EstadoTarea; puedeEjecutar: boolean }) {
  const ejecutar = useEjecutarTareaSistema();
  const ejecutando = ejecutar.isPending && ejecutar.variables === tarea.nombre;

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border py-3 first:border-t-0">
      <span className="grid min-w-0 gap-0.5">
        <span className="text-label font-semibold break-all">{tarea.nombre}</span>
        <span className="text-caption text-muted-foreground">{tarea.horario}</span>
        <span className="cifra text-caption break-words text-muted-foreground">
          Última ejecución:{' '}
          {tarea.ultimaEjecucionEn
            ? formatearFechaHoraEcuador(tarea.ultimaEjecucionEn)
            : 'todavía no se ha ejecutado'}
          {' · '}
          {ESTADO_TAREA[tarea.estado]}
        </span>
        {tarea.detalle ? (
          <span className="text-caption break-words text-muted-foreground">{tarea.detalle}</span>
        ) : null}
        {!tarea.ejecutable && tarea.motivoNoEjecutable ? (
          <span className="text-caption break-words text-muted-foreground">
            {tarea.motivoNoEjecutable}
          </span>
        ) : null}
      </span>
      {puedeEjecutar && tarea.ejecutable ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={ejecutar.isPending}
          aria-label={`Ejecutar ahora: ${tarea.nombre}`}
          onClick={() => ejecutar.mutate(tarea.nombre)}
        >
          <Play aria-hidden="true" />
          {ejecutando ? 'Ejecutando…' : 'Ejecutar ahora'}
        </Button>
      ) : null}
    </li>
  );
}

/**
 * HU-56: estado de los servicios y de las tareas programadas del sistema (DESIGN.md §Sistema).
 * La ejecución manual es solo del administrador y queda en la bitácora.
 */
export function SistemaTab() {
  const consulta = useEstadoSistema();
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');

  if (consulta.isLoading) {
    return <EsqueletoTabla filas={3} />;
  }

  if (consulta.isError || !consulta.data) {
    return <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  }

  const { servicios, tareas } = consulta.data;

  return (
    <div className="grid gap-5 min-[980px]:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-md bg-secondary text-foreground"
            >
              <Activity className="size-4" />
            </span>
            Estado de los servicios
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul aria-label="Estado de los servicios" className="m-0 list-none p-0">
            {servicios.map((servicio) => (
              <Servicio key={servicio.nombre} servicio={servicio} />
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Tareas programadas</CardTitle>
        </CardHeader>
        <CardContent>
          <ul aria-label="Tareas programadas" className="m-0 list-none p-0">
            {tareas.map((tarea) => (
              <Tarea key={tarea.nombre} tarea={tarea} puedeEjecutar={esAdmin} />
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
