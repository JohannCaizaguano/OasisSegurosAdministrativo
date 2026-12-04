import { Bell, CalendarClock, ChevronRight, CircleCheck, Clock, TriangleAlert } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useIndicadores } from '@/features/dashboard/hooks';
import { formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useRealce } from './use-realce';

/** Desde tres días de espera el pago se marca en tono de aviso, como en el panel del inicio. */
const DIAS_DE_AVISO = 3;

function textoEspera(dias: number): string {
  if (dias === 0) {
    return 'Registrado hoy';
  }
  return `Espera ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

const PULSO: Keyframe[] = [{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }];

const FILA = 'group min-h-[52px] gap-3 py-2';
const CHEVRON =
  'size-4 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-focus:translate-x-0 group-focus:opacity-100';

/**
 * Campana de avisos de la cabecera del personal (DESIGN.md §Cabecera del personal): los pagos que
 * más esperan y las cuotas vencidas, de `GET /indicadores`, cada línea con su lista ya filtrada.
 * ponytail: los recibos que requieren atención y el saldo bajo llegan cuando la SPA tenga ese dato.
 */
export function MenuAvisos() {
  const datos = useIndicadores().data;
  const porValidar = datos?.porValidar.total ?? 0;
  const vencidas = datos?.cartera.cuotasVencidas ?? 0;
  const pendientes = datos ? porValidar + vencidas : undefined;
  // El punto late solo cuando llegan avisos nuevos, no al cargar.
  const punto = useRealce<HTMLSpanElement, number | undefined>(
    pendientes,
    PULSO,
    { duration: 900, iterations: 3, easing: 'ease-in-out' },
    (antes, ahora) => (ahora ?? 0) > (antes ?? 0),
  );
  const hayAvisos = (pendientes ?? 0) > 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={hayAvisos ? `Avisos: ${pendientes} pendientes` : 'Avisos'}
        data-testid="menu-avisos"
        className="group relative grid size-control shrink-0 place-items-center rounded-full bg-card text-foreground shadow-sm transition-[background-color,box-shadow] duration-150 hover:bg-secondary hover:shadow-elevada data-[state=open]:bg-secondary"
      >
        <Bell
          aria-hidden="true"
          className="size-[21px] origin-top transition-transform duration-150 ease-out group-hover:-rotate-12 group-active:scale-[.94]"
        />
        {hayAvisos ? (
          <span
            ref={punto}
            aria-hidden="true"
            data-testid="punto-aviso"
            className="absolute top-2 right-2 size-[9px] rounded-full border-2 border-card bg-estado-error"
          />
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(380px,calc(100vw-32px))] p-2 shadow-lg">
        <div className="flex items-baseline justify-between gap-3 px-3 pt-1.5 pb-2">
          <p className="text-title font-bold">Avisos</p>
          {hayAvisos ? (
            <p className="text-caption text-muted-foreground">
              {pendientes} {pendientes === 1 ? 'pendiente' : 'pendientes'}
            </p>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        {!datos ? (
          <p className="px-3 py-3 text-cuerpo text-muted-foreground">Cargando avisos…</p>
        ) : !hayAvisos ? (
          <div className="flex items-center gap-3 px-3 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-estado-exito-fondo text-estado-exito">
              <CircleCheck aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="text-cuerpo font-semibold">Todo al día</p>
              <p className="text-caption text-muted-foreground">
                Sin pagos por validar ni cuotas vencidas.
              </p>
            </div>
          </div>
        ) : (
          <>
            {porValidar > 0 ? (
              <>
                <p className="flex items-baseline justify-between gap-3 px-3 pt-2 pb-1 text-caption font-semibold text-muted-foreground">
                  <span>Pagos por validar</span>
                  <span className="cifra font-normal">
                    {formatearMoneda(datos.porValidar.monto)} en {porValidar}
                  </span>
                </p>
                {datos.porValidar.antiguos.map((pago, indice) => {
                  const urgente = pago.diasEspera >= DIAS_DE_AVISO;
                  const IconoEspera = urgente ? TriangleAlert : Clock;
                  return (
                    <DropdownMenuItem
                      key={pago.id}
                      asChild
                      className={cn(FILA, 'animate-fila escalonado')}
                      style={{ '--i': indice } as CSSProperties}
                    >
                      <Link viewTransition to="/pagos?estado=REGISTRADO">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-label font-semibold">
                            {pago.cliente}
                          </span>
                          <span className="block truncate text-caption text-muted-foreground">
                            Póliza {pago.numeroPoliza}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="cifra block text-label font-semibold">
                            {formatearMoneda(pago.monto)}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 text-caption',
                              urgente ? 'font-semibold text-estado-aviso' : 'text-muted-foreground',
                            )}
                          >
                            <IconoEspera aria-hidden="true" className="size-3.5" />
                            {textoEspera(pago.diasEspera)}
                          </span>
                        </span>
                        <ChevronRight aria-hidden="true" className={CHEVRON} />
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </>
            ) : null}
            {vencidas > 0 ? (
              <>
                {porValidar > 0 ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  asChild
                  className={cn(FILA, 'animate-fila escalonado')}
                  style={{ '--i': datos.porValidar.antiguos.length } as CSSProperties}
                >
                  <Link
                    viewTransition
                    to="/cartera?vista=VENCIDAS"
                    aria-label={`Cuotas vencidas, ${vencidas}, ${formatearMoneda(datos.cartera.vencida)}`}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-estado-error-fondo text-estado-error">
                      <CalendarClock aria-hidden="true" className="size-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-label font-semibold">
                        {vencidas} {vencidas === 1 ? 'cuota vencida' : 'cuotas vencidas'}
                      </span>
                      <span className="block text-caption text-muted-foreground">
                        Por cobrar en la cartera
                      </span>
                    </span>
                    <span className="cifra shrink-0 text-label font-semibold text-estado-error">
                      {formatearMoneda(datos.cartera.vencida)}
                    </span>
                    <ChevronRight aria-hidden="true" className={CHEVRON} />
                  </Link>
                </DropdownMenuItem>
              </>
            ) : null}
            {porValidar > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  asChild
                  className="group justify-center gap-1.5 text-label font-semibold text-link"
                >
                  <Link viewTransition to="/pagos?estado=REGISTRADO">
                    Ver todos los pagos por validar ({porValidar})
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 transition-transform duration-150 group-focus:translate-x-0.5"
                    />
                  </Link>
                </DropdownMenuItem>
              </>
            ) : null}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
