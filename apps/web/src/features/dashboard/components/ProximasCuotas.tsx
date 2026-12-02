import type { IndicadoresPersonal } from '@oasis/shared';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Plazo } from '@/components/Plazo';
import { inicialesDe } from '@/features/clientes/nombre-cliente';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { EnlaceVerTodo, TarjetaPanel } from './TarjetaPanel';

/** Lista de tareas de cobro: primero lo vencido, luego por fecha; cada fila abre su póliza. */
export function ProximasCuotas({ cuotas }: { cuotas: IndicadoresPersonal['proximasCuotas'] }) {
  return (
    <TarjetaPanel
      titulo="Próximas cuotas"
      id="titulo-proximas-cuotas"
      Icono={CalendarClock}
      acciones={<EnlaceVerTodo to="/cartera">Ver la cartera</EnlaceVerTodo>}
    >
      {cuotas.length === 0 ? (
        <p className="py-2 text-muted-foreground">No hay cuotas pendientes por cobrar.</p>
      ) : (
        <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {cuotas.map((cuota) => {
            const vencida = cuota.diasRestantes < 0;
            return (
              <li key={cuota.cuotaId}>
                <Link
                  viewTransition
                  to={`/polizas/${cuota.polizaId}`}
                  className="group fila-interactiva flex min-h-16 items-center gap-3 rounded-md px-2 py-2 active:scale-[.99]"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-10 shrink-0 place-items-center rounded-full text-label font-semibold ring-2 ring-card',
                      vencida
                        ? 'bg-estado-error-fondo text-estado-error'
                        : 'bg-secondary text-foreground',
                    )}
                  >
                    {inicialesDe(cuota.cliente)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold transition-colors duration-150 group-hover:text-link">
                      {cuota.cliente}
                    </span>
                    <span className="block truncate text-caption text-muted-foreground">
                      Póliza {cuota.numeroPoliza} · Cuota {cuota.numero} ·{' '}
                      {formatearFecha(cuota.fechaVencimiento)}
                    </span>
                    {/* En el teléfono el plazo baja a su línea para no recortar el nombre. */}
                    <span className="block sm:hidden">
                      <Plazo fecha={cuota.fechaVencimiento} />
                    </span>
                  </span>
                  <span className="grid shrink-0 justify-items-end gap-0.5">
                    <span className="cifra font-semibold">{formatearMoneda(cuota.pendiente)}</span>
                    <span className="hidden sm:block">
                      <Plazo fecha={cuota.fechaVencimiento} />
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
        </ul>
      )}
    </TarjetaPanel>
  );
}
