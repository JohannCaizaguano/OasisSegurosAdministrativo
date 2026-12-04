import { Activity, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Skeleton } from '@/components/ui/skeleton';
import { formatearFechaHoraEcuador, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { usePagosRecientes } from '../hooks';
import { actividadReciente, haceTiempo } from '../panel';
import { EnlaceVerTodo, TarjetaPanel } from './TarjetaPanel';

const LIMITE = 6;

/**
 * Línea de tiempo de los últimos registros y validaciones. `GET /pagos` ordena primero los
 * registrados, así que se piden por estado y se unen por el instante de cada evento.
 */
export function ActividadReciente() {
  const registrados = usePagosRecientes('REGISTRADO');
  const validados = usePagosRecientes('VALIDADO');
  const error = registrados.error ?? validados.error;
  const ahora = new Date();

  let contenido;
  if (error) {
    contenido = (
      <AvisoError
        error={error}
        alReintentar={() => {
          void registrados.refetch();
          void validados.refetch();
        }}
      />
    );
  } else if (!registrados.data || !validados.data) {
    contenido = (
      <div className="grid gap-3" role="status">
        <span className="sr-only">Cargando la actividad…</span>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  } else {
    const eventos = actividadReciente(registrados.data.data, validados.data.data, LIMITE);
    contenido =
      eventos.length === 0 ? (
        <AvisoVacio descripcion="Cada pago que se registre o valide aparecerá aquí.">
          Sin movimientos todavía
        </AvisoVacio>
      ) : (
        <ol className="grid grid-cols-[minmax(0,1fr)]">
          {eventos.map(({ pago, instante }, indice) => {
            const validado = pago.estado === 'VALIDADO';
            return (
              <li key={`${pago.id}-${pago.estado}`} className="flex gap-2">
                <span aria-hidden="true" className="relative flex w-3 shrink-0 justify-center">
                  <span
                    className={cn(
                      'absolute w-px bg-border',
                      indice === 0 ? 'top-1/2' : 'top-0',
                      indice === eventos.length - 1 ? 'bottom-1/2' : 'bottom-0',
                    )}
                  />
                  <span
                    className={cn(
                      'relative mt-[26px] size-2.5 rounded-full ring-4 ring-card',
                      validado ? 'bg-estado-exito' : 'bg-estado-proceso',
                    )}
                  />
                </span>
                <Link
                  viewTransition
                  to={`/pagos?polizaId=${pago.polizaId}`}
                  className="group fila-interactiva -mr-2 flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 active:scale-[.99]"
                >
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="cifra truncate font-semibold transition-colors duration-150 group-hover:text-link">
                        Póliza {pago.numeroPoliza ?? '—'}
                      </span>
                      <span className="cifra shrink-0 font-semibold">
                        {formatearMoneda(pago.monto)}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <EstadoInsignia dominio="pago" estado={pago.estado} />
                      <time
                        dateTime={instante}
                        title={formatearFechaHoraEcuador(instante)}
                        className="text-caption text-muted-foreground"
                      >
                        {validado ? 'Validado' : 'Registrado'} {haceTiempo(instante, ahora)}
                      </time>
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="hidden size-4 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:block"
                  />
                </Link>
              </li>
            );
          })}
        </ol>
      );
  }

  return (
    <TarjetaPanel
      titulo="Actividad reciente"
      id="titulo-actividad"
      Icono={Activity}
      acciones={<EnlaceVerTodo to="/pagos">Ver los pagos</EnlaceVerTodo>}
    >
      {contenido}
    </TarjetaPanel>
  );
}
