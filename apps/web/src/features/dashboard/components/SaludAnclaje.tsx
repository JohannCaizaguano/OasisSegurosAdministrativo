import { Coins, TriangleAlert } from 'lucide-react';

import { AvisoError } from '@/components/DataState';
import { Skeleton } from '@/components/ui/skeleton';
import { formatearFechaHoraEcuador } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useSaldoOperadora } from '../hooks';
import { haceTiempo } from '../panel';

const POL = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 4 });

/** El umbral cae a la mitad de la barra: sobre él hay margen y bajo él se pinta el aviso. */
function avanceContraUmbral(saldo: number, umbral: number): number {
  return umbral > 0 ? Math.min(100, (saldo / umbral) * 50) : 100;
}

/**
 * HU-42 (DESIGN.md, Administración): saldo de la cuenta operadora en cifra dorada sobre la noche,
 * con una barra contra el umbral y un aviso con texto bajo el umbral.
 */
export function SaludAnclaje() {
  const consulta = useSaldoOperadora();
  const saldo = consulta.data;

  return (
    <section
      data-superficie="noche"
      aria-labelledby="titulo-salud-anclaje"
      className="flex h-full flex-col gap-3 rounded-lg bg-sidebar bg-[image:var(--night-glow)] p-4 text-sidebar-foreground shadow-noche riel:p-5"
    >
      <div className="flex min-h-control items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-sidebar-accent text-sidebar-primary"
        >
          <Coins className="size-5" />
        </span>
        <h2
          id="titulo-salud-anclaje"
          className="font-sans text-label font-normal text-sidebar-foreground"
        >
          Salud del anclaje
        </h2>
      </div>

      {consulta.isError ? (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : !saldo ? (
        <div className="grid gap-3" role="status">
          <span className="sr-only">Consultando el saldo…</span>
          <Skeleton className="h-10 w-48 bg-sidebar-accent" />
          <Skeleton className="h-2 w-full bg-sidebar-accent" />
        </div>
      ) : !saldo.disponible ? (
        <p className="text-sidebar-muted">Sin datos del saldo</p>
      ) : (
        <>
          <p className="text-caption text-sidebar-muted">Saldo de la cuenta operadora</p>
          <p
            className="cifra -mt-2 text-cifra leading-none font-bold text-sidebar-primary"
            data-testid="saldo-operadora"
          >
            {POL.format(Number(saldo.pol))} POL
          </p>
          <div className="relative">
            <div className="h-2 overflow-hidden rounded-full bg-sidebar-accent" aria-hidden="true">
              <div
                className={cn(
                  'h-full origin-left animate-crecer-x rounded-full [animation-delay:200ms]',
                  saldo.bajoUmbral ? 'bg-alerta-noche' : 'bg-sidebar-primary',
                )}
                style={{
                  width: `${avanceContraUmbral(Number(saldo.pol), Number(saldo.umbralPol))}%`,
                }}
              />
            </div>
            <span
              aria-hidden="true"
              className="absolute top-[-3px] left-1/2 h-3.5 w-0.5 rounded-full bg-sidebar-foreground"
            />
          </div>
          <p className="flex flex-wrap justify-between gap-2 text-caption text-sidebar-muted">
            <span>Umbral {POL.format(Number(saldo.umbralPol))} POL</span>
            <time
              dateTime={saldo.actualizadoEn}
              title={formatearFechaHoraEcuador(saldo.actualizadoEn)}
            >
              Actualizado {haceTiempo(saldo.actualizadoEn, new Date())}
            </time>
          </p>
          {saldo.bajoUmbral && (
            <p role="alert" className="flex items-start gap-2 font-semibold text-alerta-noche">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Saldo bajo: recargue la cuenta operadora
            </p>
          )}
        </>
      )}
    </section>
  );
}
