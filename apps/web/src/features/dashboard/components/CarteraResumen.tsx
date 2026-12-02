import type { IndicadoresPersonal } from '@oasis/shared';
import { ChevronRight, PieChart } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { AvisoVacio } from '@/components/DataState';
import { formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { porcentaje } from '../panel';
import { TarjetaPanel } from './TarjetaPanel';

type ClaveTramo = 'al-dia' | 'por-vencer' | 'vencida';

/**
 * Cartera como barra apilada al día, por vencer y vencida. Pasar el cursor por un tramo o por su
 * fila de la leyenda aviva ese tramo y apaga los otros; la leyenda lleva a la lista filtrada.
 */
export function CarteraResumen({
  cartera,
  retardoMs = 0,
}: {
  cartera: IndicadoresPersonal['cartera'];
  retardoMs?: number;
}) {
  const [activo, setActivo] = useState<ClaveTramo | null>(null);
  const tramos: {
    clave: ClaveTramo;
    nombre: string;
    monto: string;
    cuotas: number | null;
    enlace: string;
    color: string;
  }[] = [
    {
      clave: 'al-dia',
      nombre: 'Al día',
      monto: cartera.alDia,
      cuotas: null,
      enlace: '/cartera',
      color: 'bg-estado-exito',
    },
    {
      clave: 'por-vencer',
      nombre: 'Por vencer',
      monto: cartera.porVencer,
      cuotas: cartera.cuotasPorVencer,
      enlace: '/cartera?vista=POR_VENCER',
      color: 'bg-estado-aviso',
    },
    {
      clave: 'vencida',
      nombre: 'Vencida',
      monto: cartera.vencida,
      cuotas: cartera.cuotasVencidas,
      enlace: '/cartera?vista=VENCIDAS',
      color: 'bg-estado-error',
    },
  ];
  const totalCentavos = tramos.reduce((suma, t) => suma + Math.round(Number(t.monto) * 100), 0);
  const total = (totalCentavos / 100).toFixed(2);

  return (
    <TarjetaPanel titulo="Cartera" id="titulo-cartera" Icono={PieChart}>
      {totalCentavos === 0 ? (
        <AvisoVacio descripcion="Aparecerá cuando haya cuotas pendientes en pólizas vigentes.">
          Sin cuotas pendientes
        </AvisoVacio>
      ) : (
        <>
          <div className="grid gap-0.5">
            <p className="text-caption text-muted-foreground">Pendiente de cobro</p>
            <p className="cifra text-[28px] leading-tight font-bold">{formatearMoneda(total)}</p>
          </div>
          <div
            className="flex h-3 items-center gap-0.5"
            aria-hidden="true"
            onPointerLeave={() => setActivo(null)}
          >
            {tramos
              .filter((tramo) => Number(tramo.monto) > 0)
              .map((tramo, indice) => (
                <div
                  key={tramo.clave}
                  className="h-full min-w-1.5 origin-left animate-crecer-x"
                  style={{
                    flex: `${Math.round(Number(tramo.monto) * 100)} 1 0`,
                    animationDelay: `${retardoMs + indice * 60}ms`,
                    animationDuration: '450ms',
                  }}
                  onPointerEnter={() => setActivo(tramo.clave)}
                >
                  <div
                    className={cn(
                      'h-full rounded-full transition-[opacity,transform] duration-150',
                      tramo.color,
                      activo === tramo.clave && 'scale-y-150',
                      activo !== null && activo !== tramo.clave && 'opacity-35',
                    )}
                  />
                </div>
              ))}
          </div>
          <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {tramos.map((tramo) => (
              <li key={tramo.clave}>
                <Link
                  viewTransition
                  to={tramo.enlace}
                  onPointerEnter={() => setActivo(tramo.clave)}
                  onPointerLeave={() => setActivo(null)}
                  onFocus={() => setActivo(tramo.clave)}
                  onBlur={() => setActivo(null)}
                  className="group fila-interactiva flex min-h-[52px] items-center gap-3 rounded-md px-2 py-1.5 active:scale-[.99]"
                >
                  <span
                    className={cn('size-2.5 shrink-0 rounded-full', tramo.color)}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold transition-colors duration-150 group-hover:text-link">
                      {tramo.nombre}
                    </span>
                    <span className="block text-caption text-muted-foreground">
                      <span className="cifra">{porcentaje(tramo.monto, total)} %</span>
                      {tramo.cuotas !== null &&
                        ` · ${tramo.cuotas} ${tramo.cuotas === 1 ? 'cuota' : 'cuotas'}`}
                    </span>
                  </span>
                  <span className="cifra shrink-0 font-bold">{formatearMoneda(tramo.monto)}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </TarjetaPanel>
  );
}
