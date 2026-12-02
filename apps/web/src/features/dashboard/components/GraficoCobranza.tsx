import type { CobroMensual } from '@oasis/shared';
import { useRef, useState, type KeyboardEvent } from 'react';

import { formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { alturaBarra, nombreMes, promedioMensual } from '../panel';

const PASO_ESCALONADO_MS = 12;

function maximoDe(meses: CobroMensual[]): string {
  return meses.reduce((tope, { monto }) => (Number(monto) > Number(tope) ? monto : tope), '0');
}

function describir({ mes, monto, pagos }: CobroMensual): string {
  const nombre = `${nombreMes(mes)} de ${mes.slice(0, 4)}`;
  return `${nombre}: ${formatearMoneda(monto)} en ${pagos} ${pagos === 1 ? 'pago' : 'pagos'}`;
}

/**
 * Doce barras de pagos validados por mes. Las barras son focusables con flechas (un solo tope de
 * tabulación) y muestran su etiqueta al pasar el cursor o enfocarlas; la tabla `sr-only` repite los datos.
 */
export function GraficoCobranza({
  meses,
  retardoMs = 0,
}: {
  meses: CobroMensual[];
  /** Las barras crecen cuando su tarjeta ya llegó. */
  retardoMs?: number;
}) {
  const [activo, setActivo] = useState<number | null>(null);
  const [foco, setFoco] = useState(meses.length - 1);
  const barras = useRef<(HTMLDivElement | null)[]>([]);
  const maximo = maximoDe(meses);
  const total = meses.reduce((suma, { monto }) => suma + Number(monto), 0);
  const promedio = promedioMensual(meses.map(({ monto }) => monto));
  const alturaPromedio = alturaBarra(promedio, maximo);

  function moverFoco(indice: number) {
    const destino = Math.min(meses.length - 1, Math.max(0, indice));
    setFoco(destino);
    barras.current[destino]?.focus();
  }

  function alTeclear(evento: KeyboardEvent, indice: number) {
    const mapa: Record<string, number> = {
      ArrowLeft: indice - 1,
      ArrowRight: indice + 1,
      Home: 0,
      End: meses.length - 1,
    };
    if (evento.key in mapa) {
      evento.preventDefault();
      moverFoco(mapa[evento.key]);
    }
  }

  return (
    <figure className="m-0 grid gap-2">
      <figcaption className="sr-only">
        Pagos validados por mes, de {nombreMes(meses[0].mes)} a{' '}
        {nombreMes(meses[meses.length - 1].mes)}. Total {formatearMoneda(total)}; promedio mensual{' '}
        {formatearMoneda(promedio)}.
      </figcaption>
      <div
        role="group"
        aria-label="Pagos validados por mes: use las flechas para recorrer los meses"
        className="relative flex h-36 items-end gap-1 lg:h-44 border-b border-border sm:gap-2"
        onPointerLeave={() => setActivo(null)}
      >
        {alturaPromedio > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 z-[1] animate-velo border-t-2 border-dashed border-muted-foreground/60"
            style={{ bottom: `${alturaPromedio}%`, animationDelay: `${retardoMs + 300}ms` }}
          />
        )}
        {meses.map((mes, indice) => {
          const esActual = indice === meses.length - 1;
          const altura = alturaBarra(mes.monto, maximo);
          const visible = activo === indice;
          const atenuada = activo !== null && !visible;
          const alBorde =
            indice < 3
              ? 'left-0'
              : indice > meses.length - 4
                ? 'right-0'
                : '-translate-x-1/2 left-1/2';
          return (
            <div
              key={mes.mes}
              className="relative flex h-full min-w-0 flex-1 items-end"
              onPointerEnter={() => setActivo(indice)}
            >
              <div
                ref={(nodo) => {
                  barras.current[indice] = nodo;
                }}
                role="img"
                tabIndex={foco === indice ? 0 : -1}
                aria-label={describir(mes)}
                onFocus={() => {
                  setFoco(indice);
                  setActivo(indice);
                }}
                onBlur={() => setActivo(null)}
                onKeyDown={(evento) => alTeclear(evento, indice)}
                className={cn(
                  'w-full origin-bottom animate-crecer-y rounded-t-sm outline-offset-2 transition-[opacity,background-color] duration-150',
                  altura === 0 ? 'min-h-[3px] bg-border' : 'min-h-[6px]',
                  altura > 0 && (esActual ? 'bg-primary' : 'bg-muted-foreground/30'),
                  altura > 0 && visible && 'bg-primary',
                  atenuada && 'opacity-35',
                )}
                style={{
                  height: altura === 0 ? '3px' : `${altura}%`,
                  animationDelay: `${retardoMs + indice * PASO_ESCALONADO_MS}ms`,
                  animationDuration: '380ms',
                }}
              />
              {visible && (
                <div
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute z-10 w-max max-w-[11rem] animate-menu rounded-md bg-card px-3 py-2 text-caption shadow-md',
                    alBorde,
                    indice < 3
                      ? 'origin-bottom-left'
                      : indice > meses.length - 4
                        ? 'origin-bottom-right'
                        : 'origin-bottom',
                  )}
                  style={{ bottom: `calc(${Math.max(altura, 3)}% + 6px)` }}
                >
                  <span className="block font-semibold capitalize">
                    {nombreMes(mes.mes)} {mes.mes.slice(0, 4)}
                  </span>
                  <span className="cifra block font-bold">{formatearMoneda(mes.monto)}</span>
                  <span className="block text-muted-foreground">
                    {mes.pagos} {mes.pagos === 1 ? 'pago' : 'pagos'}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex gap-1 sm:gap-2" aria-hidden="true">
        {meses.map((mes, indice) => (
          <span
            key={mes.mes}
            className={cn(
              'flex-1 text-center text-mini',
              indice === meses.length - 1 ? 'font-bold text-foreground' : 'text-muted-foreground',
            )}
          >
            {nombreMes(mes.mes, true)}
          </span>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" aria-hidden="true" />
          Mes actual
        </span>
        {alturaPromedio > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 border-t-2 border-dashed border-muted-foreground/60"
              aria-hidden="true"
            />
            Promedio de 12 meses{' '}
            <span className="cifra font-semibold text-foreground">{formatearMoneda(promedio)}</span>
          </span>
        )}
      </p>
      <table className="sr-only">
        <caption>Pagos validados por mes</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">Monto</th>
            <th scope="col">Pagos</th>
          </tr>
        </thead>
        <tbody>
          {meses.map((mes) => (
            <tr key={mes.mes}>
              <th scope="row">
                {nombreMes(mes.mes)} de {mes.mes.slice(0, 4)}
              </th>
              <td>{formatearMoneda(mes.monto)}</td>
              <td>{mes.pagos}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
