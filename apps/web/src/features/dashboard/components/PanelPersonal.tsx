import { Building2, Shapes } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/lib/auth-store';
import { useFiltrosEnUrl } from '@/lib/use-filtros-url';
import { cn } from '@/lib/utils';

import { useIndicadores } from '../hooks';
import { ActividadReciente } from './ActividadReciente';
import { BarrasSegmento } from './BarrasSegmento';
import { CarteraResumen } from './CarteraResumen';
import { CifrasPanel } from './CifrasPanel';
import { Cobranza } from './Cobranza';
import { PorValidar } from './PorValidar';
import { RegistroRapido } from './RegistroRapido';
import { ProximasCuotas } from './ProximasCuotas';
import { RecibosAnclaje } from './RecibosAnclaje';
import { SaludAnclaje } from './SaludAnclaje';
import { TarjetaPanel } from './TarjetaPanel';

/** Los datos de una tarjeta crecen cuando ella ya llegó (DESIGN.md §Datos que llegan). */
const TRAS_LA_TARJETA_MS = 200;

/**
 * Celda de la rejilla con su entrada: sube escalonada 40 ms por índice. La entrada va en la celda
 * y no en la tarjeta para que el `transform` del hover no compita con el de la animación.
 */
function Celda({
  indice,
  className,
  children,
}: {
  indice: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn('escalonado min-w-0 animate-panel', className)}
      style={{ '--i': indice } as CSSProperties}
    >
      {children}
    </div>
  );
}

function Leyenda() {
  return (
    <p className="flex items-center gap-3 text-caption text-muted-foreground" aria-hidden="true">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-primary" /> Cobrado
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-input" /> Pendiente
      </span>
    </p>
  );
}

function EsqueletoPanel() {
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)] gap-4 riel:gap-5 lg:grid-cols-12"
      aria-busy="true"
      role="status"
    >
      <span className="sr-only">Cargando el panel…</span>
      <Skeleton className="h-[420px] rounded-lg lg:col-span-5" />
      <Skeleton className="h-[420px] rounded-lg lg:col-span-7" />
      <div className="grid grid-cols-2 gap-3 lg:col-span-12 lg:grid-cols-4 lg:gap-5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[150px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-[460px] rounded-lg lg:col-span-7" />
      <Skeleton className="h-[460px] rounded-lg lg:col-span-5" />
    </div>
  );
}

/**
 * Inicio del personal (The Task First Rule): primero lo que hay que validar, luego el resto. En
 * el teléfono el orden del DOM es la prioridad (por validar, cifras, cobranza, cuotas, actividad);
 * en escritorio la cobranza sube junto a «Por validar». El rango de fechas filtra las cifras y la
 * cobranza, y vive en la URL para poder recargar y compartir la vista.
 */
export function PanelPersonal() {
  const filtros = useFiltrosEnUrl<'desde' | 'hasta'>();
  const desde = filtros.leer('desde') ?? '';
  const hasta = filtros.leer('hasta') ?? '';
  const rangoInvalido = !!desde && !!hasta && desde > hasta;
  const indicadores = useIndicadores({
    desde: desde || undefined,
    hasta: rangoInvalido ? undefined : hasta || undefined,
  });
  // DESIGN.md: lo que es solo del administrador se oculta al operador, no se deshabilita.
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="panel-desde">Desde</Label>
          <Input
            id="panel-desde"
            type="date"
            value={desde}
            max={hasta || undefined}
            onChange={(evento) => filtros.cambiar({ desde: evento.target.value || undefined })}
            className="w-40"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="panel-hasta">Hasta</Label>
          <Input
            id="panel-hasta"
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(evento) => filtros.cambiar({ hasta: evento.target.value || undefined })}
            className="w-40"
          />
        </div>
        <Button
          type="button"
          variant="quiet"
          disabled={!desde && !hasta}
          onClick={() => filtros.cambiar({ desde: undefined, hasta: undefined })}
        >
          Limpiar periodo
        </Button>
        <p className="max-w-[40ch] text-caption text-muted-foreground">
          Sin fechas, el panel muestra la cobranza de los últimos doce meses.
        </p>
      </div>
      {rangoInvalido ? (
        <p role="alert" className="text-caption font-semibold text-estado-error">
          La fecha «hasta» no puede ser anterior a «desde».
        </p>
      ) : null}

      {indicadores.isLoading ? (
        <EsqueletoPanel />
      ) : indicadores.isError || !indicadores.data ? (
        <AvisoError error={indicadores.error} alReintentar={() => void indicadores.refetch()} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 riel:gap-5 lg:grid-cols-12">
          <Celda indice={0} className="lg:order-first lg:col-span-5">
            <PorValidar datos={indicadores.data.porValidar} />
          </Celda>

          <div className="lg:col-span-12">
            <CifrasPanel
              polizas={indicadores.data.polizas}
              polizasPorVencer30Dias={indicadores.data.polizasPorVencer30Dias}
              cartera={indicadores.data.cartera}
              aseguradoras={indicadores.data.porAseguradora.length}
              ramos={indicadores.data.porRamo.length}
              indiceInicial={2}
            />
          </div>

          <Celda indice={1} className="lg:col-span-12">
            <RegistroRapido />
          </Celda>

          <Celda indice={1} className="lg:order-first lg:col-span-7">
            <Cobranza
              cobranza={indicadores.data.cobranza}
              desde={desde || undefined}
              hasta={rangoInvalido ? undefined : hasta || undefined}
            />
          </Celda>

          <Celda indice={4} className="lg:col-span-7">
            <ProximasCuotas cuotas={indicadores.data.proximasCuotas} />
          </Celda>

          <Celda indice={5} className="lg:col-span-5">
            <ActividadReciente />
          </Celda>

          <Celda indice={6} className="lg:col-span-5">
            <CarteraResumen cartera={indicadores.data.cartera} retardoMs={TRAS_LA_TARJETA_MS} />
          </Celda>

          <Celda indice={6} className="lg:col-span-7">
            <TarjetaPanel
              titulo="Por aseguradora"
              id="titulo-aseguradora"
              Icono={Building2}
              acciones={<Leyenda />}
            >
              {indicadores.data.porAseguradora.length === 0 ? (
                <AvisoVacio descripcion="Aparecerán con las pólizas vigentes.">
                  Sin aseguradoras con pólizas
                </AvisoVacio>
              ) : (
                <BarrasSegmento
                  retardoMs={TRAS_LA_TARJETA_MS}
                  className="sm:grid-cols-2 sm:gap-x-6"
                  segmentos={indicadores.data.porAseguradora.map((a) => ({
                    ...a,
                    enlace: `/cartera?aseguradoraId=${a.id}`,
                  }))}
                />
              )}
            </TarjetaPanel>
          </Celda>

          <Celda indice={6} className="lg:col-span-12">
            <TarjetaPanel titulo="Por ramo" id="titulo-ramo" Icono={Shapes} acciones={<Leyenda />}>
              {indicadores.data.porRamo.length === 0 ? (
                <AvisoVacio descripcion="Aparecerán con las pólizas vigentes.">
                  Sin ramos con pólizas
                </AvisoVacio>
              ) : (
                <BarrasSegmento
                  retardoMs={TRAS_LA_TARJETA_MS}
                  className="sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-3"
                  segmentos={indicadores.data.porRamo.map((r) => ({
                    ...r,
                    nombre: <RamoEtiqueta codigo={r.codigo} nombre={r.nombre} />,
                    enlace: `/polizas?ramoId=${r.id}`,
                  }))}
                />
              )}
            </TarjetaPanel>
          </Celda>

          {esAdmin && (
            <>
              <Celda indice={6} className="lg:col-span-5">
                <SaludAnclaje />
              </Celda>
              <Celda indice={6} className="lg:col-span-7">
                <RecibosAnclaje recibos={indicadores.data.recibos} />
              </Celda>
            </>
          )}
        </div>
      )}
    </div>
  );
}
