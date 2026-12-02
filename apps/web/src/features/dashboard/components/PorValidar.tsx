import type { IndicadoresPersonal } from '@oasis/shared';
import { CheckCircle2, ChevronRight, ClipboardCheck, Clock, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { inicialesDe } from '@/features/clientes/nombre-cliente';
import { formatearMoneda } from '@/lib/format';
import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

const DIAS_DE_AVISO = 3;
const LISTA = '/pagos?estado=REGISTRADO';

function textoEspera(dias: number): string {
  if (dias === 0) {
    return 'Registrado hoy';
  }
  return `Espera ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

/** The Task First Rule: la única tarjeta de noche del inicio es lo que hay que validar. */
export function PorValidar({ datos }: { datos: IndicadoresPersonal['porValidar'] }) {
  const cifra = useCifraAnimada(datos.total);
  const vacio = datos.total === 0;

  return (
    <section
      data-superficie="noche"
      aria-labelledby="titulo-por-validar"
      className="tarjeta-interactiva-noche flex h-full flex-col gap-4 rounded-lg bg-sidebar bg-[image:var(--night-glow)] p-4 text-sidebar-foreground shadow-noche riel:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 id="titulo-por-validar" className="font-sans text-label font-normal">
            Por validar
          </h2>
          <p
            className="cifra text-[40px] leading-none font-bold text-sidebar-primary"
            data-testid="cifra-por-validar"
          >
            {Math.max(0, Math.round(cifra ?? datos.total))}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-sidebar-accent text-sidebar-primary"
        >
          <ClipboardCheck className="size-5" />
        </span>
      </div>

      {vacio ? (
        <>
          <p className="-mt-2 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="size-5 text-sidebar-primary" aria-hidden="true" />
            Todo validado
          </p>
          <p className="text-sidebar-muted">No hay pagos esperando revisión.</p>
        </>
      ) : (
        <>
          <p className="-mt-2 text-sidebar-muted">
            <span className="cifra font-semibold text-sidebar-foreground">
              {formatearMoneda(datos.monto)}
            </span>{' '}
            en {datos.total} {datos.total === 1 ? 'pago' : 'pagos'}
          </p>
          <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)] gap-0.5">
            {datos.antiguos.map((pago) => {
              const urgente = pago.diasEspera >= DIAS_DE_AVISO;
              return (
                <li key={pago.id}>
                  <Link
                    viewTransition
                    to={LISTA}
                    className="group flex min-h-[56px] items-center gap-3 rounded-md px-2 py-2 transition-[background-color,transform] duration-150 hover:bg-sidebar-accent active:scale-[.99] active:bg-sidebar-accent"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-sidebar-accent text-caption font-semibold ring-1 ring-sidebar-primary/30 transition-colors duration-150 group-hover:bg-sidebar"
                    >
                      {inicialesDe(pago.cliente)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{pago.cliente}</span>
                      <span className="block truncate text-caption text-sidebar-muted">
                        Póliza {pago.numeroPoliza}
                      </span>
                    </span>
                    <span className="grid shrink-0 justify-items-end gap-0.5">
                      <span className="cifra font-semibold">{formatearMoneda(pago.monto)}</span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full text-caption whitespace-nowrap',
                          urgente
                            ? 'bg-sidebar-primary/15 px-2 font-semibold text-sidebar-primary'
                            : 'text-sidebar-muted',
                        )}
                      >
                        {urgente ? (
                          <TriangleAlert className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="size-3.5" aria-hidden="true" />
                        )}
                        {textoEspera(pago.diasEspera)}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="hidden size-4 shrink-0 -translate-x-1 text-sidebar-muted opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 sm:block"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Button asChild variant="dorado" size="lg" className="mt-auto w-full sm:w-auto sm:self-start">
        <Link viewTransition to={LISTA}>
          {vacio ? 'Ver los pagos' : 'Validar pagos'}
        </Link>
      </Button>
    </section>
  );
}
