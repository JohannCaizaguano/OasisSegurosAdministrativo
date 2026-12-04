import type { PagoCliente } from '@oasis/shared';
import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

import { useMisIndicadores, useMisPagos } from '../hooks';
import { polizasDestacadas, POLIZAS_EN_INICIO, urgenteDe } from '../portal-cliente';
import { HeroePortal } from './HeroePortal';
import { HistorialPagos, PagoEnCurso } from './HistorialPagos';
import { ResumenPortal } from './ResumenPortal';
import { TarjetaPolizaCliente } from './TarjetaPolizaCliente';

/** Esqueleto del héroe con su misma noche y su anillo: la carga no cambia de mundo. */
function EsqueletoHeroe() {
  const barra = 'rounded-md bg-sidebar-foreground/10 motion-safe:animate-pulse';
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 rounded-xl bg-sidebar p-[18px] shadow-noche riel:p-7"
    >
      <div className="grid content-start gap-3">
        <div className={`h-6 w-24 rounded-full ${barra}`} />
        <div className={`h-4 w-40 ${barra}`} />
        <div className={`h-10 w-36 ${barra}`} />
        <div className={`h-4 w-48 ${barra}`} />
      </div>
      <div className="size-[88px] rounded-full shadow-[inset_0_0_0_7px_rgb(240_239_237/0.1)] min-[1100px]:size-[132px]" />
      <div className="col-span-2 grid grid-cols-2 gap-2 min-[480px]:flex">
        <div className={`h-12 min-[480px]:w-36 ${barra}`} />
        <div className={`h-12 min-[480px]:w-36 ${barra}`} />
      </div>
    </div>
  );
}

function EsqueletoResumen() {
  return (
    <div
      aria-hidden="true"
      className="flex gap-2.5 overflow-hidden min-[520px]:grid min-[520px]:grid-cols-3"
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex min-h-[104px] min-w-[78%] items-start gap-3 rounded-lg bg-card p-4 shadow-sm min-[520px]:min-w-0"
        >
          <Skeleton className="size-11 shrink-0 rounded-[10px]" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EsqueletoPolizas() {
  return (
    <div className="grid gap-3" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="grid gap-3.5 rounded-lg bg-card p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <Skeleton className="size-11 shrink-0 rounded-[10px]" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3.5 w-48" />
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

function EsqueletoPagos() {
  return (
    <div className="grid gap-2" aria-hidden="true">
      <Skeleton className="ml-1 h-3 w-28" />
      <div className="divide-y divide-border rounded-lg bg-card shadow-sm">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex min-h-16 items-center gap-3 px-4 py-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Los vacíos van en una tarjeta de papel, al mismo nivel que las tarjetas que reemplazan. */
function Vacio({ children }: { children: ReactNode }) {
  return <div className="animate-fila rounded-lg bg-card shadow-sm">{children}</div>;
}

/** Pagos en curso (REGISTRADO) arriba; el resto, como historial agrupado por mes. */
function ListaPagos({ pagos }: { pagos: PagoCliente[] }) {
  const enCurso = pagos.filter((pago) => pago.estado === 'REGISTRADO');
  const historial = pagos
    .filter((pago) => pago.estado !== 'REGISTRADO')
    .sort(
      (a, b) => b.fechaPago.localeCompare(a.fechaPago) || b.createdAt.localeCompare(a.createdAt),
    );

  return (
    <>
      {enCurso.length > 0 ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
          <h3 className="text-cuerpo font-semibold">En curso</h3>
          <ul className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2.5 p-0">
            {enCurso.map((pago) => (
              <PagoEnCurso key={pago.id} pago={pago} />
            ))}
          </ul>
        </div>
      ) : null}
      {historial.length > 0 ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
          <h3 className="text-cuerpo font-semibold">Historial</h3>
          <HistorialPagos pagos={historial} />
        </div>
      ) : null}
    </>
  );
}

/** Panel del asegurado (rol CLIENTE): lo urgente, un resumen, sus pólizas y sus pagos. */
export function PanelCliente() {
  const indicadores = useMisIndicadores();
  const pagos = useMisPagos();
  const polizas = indicadores.data?.polizas ?? [];
  const listaPagos = pagos.data?.data ?? [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 riel:gap-6">
      {indicadores.data && pagos.data ? (
        <HeroePortal urgente={urgenteDe(polizas, listaPagos)} />
      ) : indicadores.isLoading || pagos.isLoading ? (
        <EsqueletoHeroe />
      ) : null}

      {indicadores.data && polizas.length > 0 ? (
        <ResumenPortal polizas={polizas} pagosPorMes={indicadores.data.pagosPorMes} />
      ) : indicadores.isLoading ? (
        <EsqueletoResumen />
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6">
        <section aria-labelledby="titulo-polizas" className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <h2 id="titulo-polizas" className="text-title font-bold">
            Mis pólizas
          </h2>
          {indicadores.isLoading ? (
            <EsqueletoPolizas />
          ) : indicadores.isError ? (
            <AvisoError error={indicadores.error} alReintentar={() => void indicadores.refetch()} />
          ) : polizas.length === 0 ? (
            <Vacio>
              <AvisoVacio descripcion="Cuando Oasis Seguros registre una póliza a su nombre, aparecerá aquí.">
                Aún no tiene pólizas registradas.
              </AvisoVacio>
            </Vacio>
          ) : (
            <>
              <ul aria-label="Pólizas destacadas" className="m-0 grid list-none gap-3 p-0">
                {polizasDestacadas(polizas).map((poliza, indice) => (
                  <TarjetaPolizaCliente key={poliza.id} poliza={poliza} indice={indice} />
                ))}
              </ul>
              {polizas.length > POLIZAS_EN_INICIO ? (
                <Button asChild variant="secondary" className="justify-self-start">
                  <Link viewTransition to="/portal/polizas">
                    Ver todas mis pólizas ({polizas.length})
                  </Link>
                </Button>
              ) : null}
            </>
          )}
        </section>

        <section
          id="pagos"
          aria-labelledby="titulo-pagos"
          className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4"
        >
          <h2 id="titulo-pagos" className="text-title font-bold">
            Mis pagos
          </h2>
          {pagos.isLoading ? (
            <EsqueletoPagos />
          ) : pagos.isError ? (
            <AvisoError error={pagos.error} alReintentar={() => void pagos.refetch()} />
          ) : listaPagos.length === 0 ? (
            <Vacio>
              <AvisoVacio descripcion="Cuando Oasis Seguros valide un pago de sus pólizas, aparecerá aquí con su recibo verificable.">
                Aún no tiene pagos registrados.
              </AvisoVacio>
            </Vacio>
          ) : (
            <ListaPagos pagos={listaPagos} />
          )}
          <p className="flex items-start gap-2 text-label text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-estado-exito" aria-hidden="true" />
            Cada pago validado emite un recibo verificable de Oasis Seguros.
          </p>
        </section>
      </div>
    </div>
  );
}
