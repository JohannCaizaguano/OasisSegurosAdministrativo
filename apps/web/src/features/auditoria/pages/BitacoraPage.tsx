import type { AccionAuditoria, RegistroBitacora } from '@oasis/shared';
import { ACCIONES_AUDITORIA, fechaEnGuayaquil } from '@oasis/shared';
import { ChevronDown, Download, FilterX, UserRound } from 'lucide-react';
import { Fragment, useId, useState, type CSSProperties } from 'react';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { CLASES_TONO } from '@/components/estados';
import { Paginacion } from '@/components/Paginacion';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

import { useBitacora, useDescargarBitacora, useUsuariosParaFiltro } from '../hooks';
import { ACCIONES, agruparPorDia, horaEcuador, presentacionAccion } from '../linea-tiempo';

/** La bitácora y la conciliación muestran 6 filas por página (DESIGN.md §Densidad). */
const PAGE_SIZE = 6;

const ETIQUETAS_ENTIDAD: Record<string, string> = {
  Poliza: 'Póliza',
  PlanCuotas: 'Plan de cuotas',
  TareaSistema: 'Tarea del sistema',
};
const TODOS = 'TODOS';
const TODAS = 'TODAS';

function etiquetaEntidad(entidad: string): string {
  return ETIQUETAS_ENTIDAD[entidad] ?? entidad;
}

function textoDe(valor: unknown): string {
  return typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean'
    ? String(valor)
    : JSON.stringify(valor);
}

/** Un evento de la línea de tiempo: punto con el icono de la acción y detalle desplegable. */
function Evento({ registro, indice }: { registro: RegistroBitacora; indice: number }) {
  const [abierto, setAbierto] = useState(false);
  const idDetalle = useId();
  const { texto, icono: Icono, tono } = presentacionAccion(registro.accion);
  const hora = horaEcuador(registro.creadoEn);
  const extras = Object.entries(registro.detalle ?? {});
  const tieneDetalle = Boolean(registro.ip || registro.entidadId || extras.length > 0);

  const actor =
    registro.usuario === null
      ? 'Sistema'
      : (registro.usuario?.email ?? registro.usuarioEmail ?? 'Sistema');

  return (
    <li
      style={{ '--i': indice } as CSSProperties}
      className="relative grid animate-fila grid-cols-[2rem_minmax(0,1fr)] gap-x-3 escalonado"
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative z-10 mt-2.5 grid size-8 place-items-center rounded-full ring-4 ring-card',
          CLASES_TONO[tono],
        )}
      >
        <Icono className="size-4" />
      </span>
      <div className="min-w-0 rounded-lg px-3 py-2.5 fila-interactiva">
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="text-label">
              <span className="font-semibold">{texto}</span>
              <span className="text-muted-foreground"> · {etiquetaEntidad(registro.entidad)}</span>
            </p>
            <p className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
              <UserRound aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">{actor}</span>
            </p>
          </div>
          <div className="-my-1 flex shrink-0 items-center gap-0.5">
            <time dateTime={registro.creadoEn} className="cifra text-caption text-muted-foreground">
              {hora}
            </time>
            {tieneDetalle ? (
              <button
                type="button"
                aria-expanded={abierto}
                aria-controls={idDetalle}
                aria-label={`Ver detalle: ${texto} de las ${hora}`}
                onClick={() => setAbierto((actual) => !actual)}
                className="grid size-control place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground"
              >
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    'size-[18px] transition-transform duration-200 ease-cajon',
                    abierto && 'rotate-180',
                  )}
                />
              </button>
            ) : null}
          </div>
        </div>
        {tieneDetalle ? (
          <div
            id={idDetalle}
            inert={!abierto}
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-250 ease-cajon',
              abierto ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <div className="overflow-hidden">
              <dl className="mt-2.5 grid gap-x-4 gap-y-1.5 rounded-md bg-background p-3 text-caption sm:grid-cols-[max-content_minmax(0,1fr)]">
                {registro.entidadId ? (
                  <>
                    <dt className="text-muted-foreground">Registro</dt>
                    <dd className="font-mono break-all">{registro.entidadId}</dd>
                  </>
                ) : null}
                {registro.ip ? (
                  <>
                    <dt className="text-muted-foreground">IP</dt>
                    <dd className="cifra">{registro.ip}</dd>
                  </>
                ) : null}
                {extras.map(([clave, valor]) => (
                  <Fragment key={clave}>
                    <dt className="text-muted-foreground">{clave}</dt>
                    <dd className="font-mono break-all">{textoDe(valor)}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function BitacoraPage({ incrustada = false }: { incrustada?: boolean }) {
  const idUsuario = useId();
  const idAccion = useId();
  const idDesde = useId();
  const idHasta = useId();

  const [usuarioId, setUsuarioId] = useState(TODOS);
  const [accion, setAccion] = useState(TODAS);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);

  const usuarios = useUsuariosParaFiltro();
  const filtros = {
    usuarioId: usuarioId === TODOS ? undefined : usuarioId,
    accion: accion === TODAS ? undefined : (accion as AccionAuditoria),
    desde: desde || undefined,
    hasta: hasta || undefined,
  };
  const consulta = useBitacora({ page: pagina, pageSize: PAGE_SIZE, ...filtros });
  const exportar = useDescargarBitacora();

  const meta = consulta.data?.meta;

  function limpiarFiltros() {
    setUsuarioId(TODOS);
    setAccion(TODAS);
    setDesde('');
    setHasta('');
    setPagina(1);
  }

  const hayFiltros = usuarioId !== TODOS || accion !== TODAS || desde !== '' || hasta !== '';
  const grupos = agruparPorDia(consulta.data?.data ?? [], fechaEnGuayaquil(new Date()));

  return (
    <div className="grid gap-5">
      {incrustada ? null : (
        <Encabezado
          titulo="Bitácora"
          descripcion="Quién hizo qué y cuándo: acciones del sistema con su usuario, fecha, IP y entidad."
        />
      )}

      {/* min-w-0: sin él, el contenido largo estira la pista del grid. */}
      <Card className="min-w-0">
        <div className="grid gap-4 p-5 pb-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="grid gap-0.5">
              <h2 className="text-title font-bold">Actividad del sistema</h2>
              <p className="text-caption text-muted-foreground">
                Cada acción del personal queda registrada y no se puede editar ni borrar.
              </p>
            </div>
            <span aria-live="polite" className="cifra text-label text-muted-foreground">
              {meta ? `${meta.total} ${meta.total === 1 ? 'registro' : 'registros'}` : '—'}
            </span>
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={exportar.isPending}
              onClick={() => exportar.mutate(filtros)}
            >
              <Download aria-hidden="true" />
              {exportar.isPending ? 'Exportando…' : 'Exportar CSV'}
            </Button>
          </div>

          <div className="grid grid-cols-2 items-end gap-3 rounded-lg bg-background p-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <div className="col-span-2 grid gap-1.5 lg:col-span-1">
              <Label htmlFor={idUsuario}>Usuario</Label>
              <Select
                value={usuarioId}
                onValueChange={(valor) => {
                  setUsuarioId(valor);
                  setPagina(1);
                }}
              >
                <SelectTrigger id={idUsuario}>
                  <SelectValue placeholder="Usuario" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos los usuarios</SelectItem>
                  {(usuarios.data ?? []).map((usuario) => (
                    <SelectItem key={usuario.id} value={usuario.id}>
                      {usuario.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-2 grid gap-1.5 lg:col-span-1">
              <Label htmlFor={idAccion}>Acción</Label>
              <Select
                value={accion}
                onValueChange={(valor) => {
                  setAccion(valor);
                  setPagina(1);
                }}
              >
                <SelectTrigger id={idAccion}>
                  <SelectValue placeholder="Acción" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODAS}>Todas las acciones</SelectItem>
                  {ACCIONES_AUDITORIA.map((valor) => (
                    <SelectItem key={valor} value={valor}>
                      {ACCIONES[valor].texto}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={idDesde}>Desde</Label>
              <Input
                id={idDesde}
                type="date"
                value={desde}
                max={hasta || undefined}
                onChange={(evento) => {
                  setDesde(evento.target.value);
                  setPagina(1);
                }}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={idHasta}>Hasta</Label>
              <Input
                id={idHasta}
                type="date"
                value={hasta}
                min={desde || undefined}
                onChange={(evento) => {
                  setHasta(evento.target.value);
                  setPagina(1);
                }}
              />
            </div>

            <Button
              type="button"
              variant="quiet"
              className="col-span-2 min-h-input lg:col-span-1"
              disabled={!hayFiltros}
              onClick={limpiarFiltros}
            >
              <FilterX aria-hidden="true" />
              Limpiar filtros
            </Button>
          </div>
        </div>

        <div className="px-3 pb-4 riel:px-5">
          {consulta.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : grupos.length === 0 ? (
            <AvisoVacio
              descripcion={
                hayFiltros
                  ? 'Pruebe con otro usuario, otra acción u otras fechas.'
                  : 'Las acciones del personal aparecerán aquí.'
              }
              accion={
                hayFiltros ? (
                  <Button type="button" variant="secondary" size="sm" onClick={limpiarFiltros}>
                    Quitar filtros
                  </Button>
                ) : undefined
              }
            >
              No hay registros con estos filtros
            </AvisoVacio>
          ) : (
            <div key={meta?.page} className="grid gap-5">
              {grupos.map((grupo) => (
                <section
                  key={grupo.clave}
                  aria-labelledby={`dia-${grupo.clave}`}
                  className="grid gap-1"
                >
                  <div className="flex items-baseline gap-2 pl-1">
                    <h3 id={`dia-${grupo.clave}`} className="cifra text-label font-bold">
                      {grupo.titulo}
                    </h3>
                    <span className="text-caption text-muted-foreground">
                      {grupo.registros.length} {grupo.registros.length === 1 ? 'evento' : 'eventos'}
                    </span>
                  </div>
                  <ol
                    aria-label={`Eventos del ${grupo.titulo === 'Hoy' || grupo.titulo === 'Ayer' ? grupo.titulo.toLowerCase() : grupo.titulo}`}
                    className="relative grid gap-1 before:absolute before:top-4 before:bottom-4 before:left-4 before:w-px before:-translate-x-1/2 before:bg-border"
                  >
                    {grupo.registros.map((registro, indice) => (
                      <Evento key={registro.id} registro={registro} indice={indice} />
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>
      </Card>

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={meta.page}
          pageSize={PAGE_SIZE}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}
    </div>
  );
}
