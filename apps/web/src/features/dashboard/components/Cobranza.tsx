import type { IndicadoresPersonal } from '@oasis/shared';
import { ChartColumn, Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';

import { formatearMoneda } from '@/lib/format';
import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

import { nombreMes, porcentaje, variacion, type Variacion } from '../panel';
import { GraficoCobranza } from './GraficoCobranza';
import { EnlaceVerTodo, TarjetaPanel } from './TarjetaPanel';

const COMPARACION: Record<Variacion['tipo'], { Icono: LucideIcon; clase: string }> = {
  sube: { Icono: TrendingUp, clase: 'bg-estado-exito-fondo text-estado-exito' },
  baja: { Icono: TrendingDown, clase: 'bg-estado-error-fondo text-estado-error' },
  igual: { Icono: Minus, clase: 'bg-secondary text-muted-foreground' },
  nuevo: { Icono: TrendingUp, clase: 'bg-estado-exito-fondo text-estado-exito' },
};

function Comparacion({ cobranza }: { cobranza: IndicadoresPersonal['cobranza'] }) {
  const anterior = nombreMes(cobranza.meses[cobranza.meses.length - 2].mes);
  const cambio = variacion(cobranza.mesActual, cobranza.mesAnterior);
  const { Icono, clase } = COMPARACION[cambio.tipo];
  const texto = {
    sube: `${cambio.porcentaje} % más que ${anterior}`,
    baja: `${cambio.porcentaje} % menos que ${anterior}`,
    igual: `Igual que ${anterior}`,
    nuevo: `Sin cobros en ${anterior}`,
  }[cambio.tipo];

  return (
    <p
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-semibold',
        clase,
      )}
    >
      <Icono className="size-4" aria-hidden="true" />
      {texto}
    </p>
  );
}

/** Retardo de las barras: crecen cuando su tarjeta ya llegó (DESIGN.md §Datos que llegan). */
const TRAS_LA_TARJETA_MS = 180;

export function Cobranza({
  cobranza,
  desde,
  hasta,
}: {
  cobranza: IndicadoresPersonal['cobranza'];
  /** HU-30: el rango elegido en el panel manda sobre el último mes del gráfico. */
  desde?: string;
  hasta?: string;
}) {
  const mes = nombreMes(cobranza.meses[cobranza.meses.length - 1].mes);
  const cubierto = porcentaje(cobranza.cubiertoMes, cobranza.esperadoMes);
  const sinCuotas = Number(cobranza.esperadoMes) === 0;
  const mostrado = useCifraAnimada(Number(cobranza.mesActual)) ?? Number(cobranza.mesActual);
  // Sin rango, el mes del gráfico abre sus cobros; con rango, se respeta el periodo elegido.
  const periodo = cobranza.meses[cobranza.meses.length - 1].mes;
  const diasDelMes = new Date(
    Number(periodo.slice(0, 4)),
    Number(periodo.slice(5, 7)),
    0,
  ).getDate();
  const enlace =
    desde || hasta
      ? `/pagos?estado=VALIDADO${desde ? `&desde=${desde}` : ''}${hasta ? `&hasta=${hasta}` : ''}`
      : `/pagos?estado=VALIDADO&desde=${periodo}-01&hasta=${periodo}-${String(diasDelMes).padStart(2, '0')}`;

  return (
    <TarjetaPanel
      titulo={`Cobranza de ${mes}`}
      id="titulo-cobranza"
      Icono={ChartColumn}
      acciones={<EnlaceVerTodo to={enlace}>Ver los cobros</EnlaceVerTodo>}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p
          className="cifra text-[28px] leading-none font-bold riel:text-cifra"
          data-testid="cobranza-mes-actual"
        >
          <span aria-hidden="true">{formatearMoneda(mostrado)}</span>
          <span className="sr-only">{formatearMoneda(cobranza.mesActual)}</span>
        </p>
        <Comparacion cobranza={cobranza} />
      </div>

      <div className="grid gap-1.5">
        {sinCuotas ? (
          <p className="text-muted-foreground">Este mes no vence ninguna cuota.</p>
        ) : (
          <>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span>
                Cubierto el <strong className="cifra">{cubierto} %</strong> de lo que vence este mes
              </span>
              <span className="text-caption text-muted-foreground">
                <span className="cifra">{formatearMoneda(cobranza.cubiertoMes)}</span> de{' '}
                <span className="cifra">{formatearMoneda(cobranza.esperadoMes)}</span>
              </span>
            </p>
            <div
              role="progressbar"
              aria-label="Avance de lo cubierto del mes"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={cubierto}
              className="h-2 overflow-hidden rounded-full bg-secondary"
            >
              <div
                className="h-full origin-left animate-crecer-x rounded-full bg-estado-exito"
                style={{
                  width: `${cubierto}%`,
                  animationDelay: `${TRAS_LA_TARJETA_MS}ms`,
                  animationDuration: '450ms',
                }}
              />
            </div>
          </>
        )}
      </div>

      <GraficoCobranza meses={cobranza.meses} retardoMs={TRAS_LA_TARJETA_MS} />
    </TarjetaPanel>
  );
}
