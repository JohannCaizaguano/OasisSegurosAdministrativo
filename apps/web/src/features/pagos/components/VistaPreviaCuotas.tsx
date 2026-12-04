import { CircleAlert, ListChecks } from 'lucide-react';

import type { CSSProperties } from 'react';

import { CLASES_TONO, presentacionDe } from '@/components/estados';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import type { PasoVistaPrevia, VistaPrevia } from '../vista-previa';

/**
 * Las cuotas que cubriría el pago como línea de tiempo (puntos de 24 px de DESIGN.md), en el
 * orden en que se aplican. Es la misma información que la frase, para quien la lee de un vistazo.
 */
export function LineaVistaPrevia({ pasos }: { pasos: PasoVistaPrevia[] }) {
  return (
    <ol aria-label="Cuotas que cubriría" className="m-0 grid list-none gap-0 p-0">
      {pasos.map((paso, indice) => {
        const { tono, icono: Icono, texto } = presentacionDe('cuota', paso.estado);
        return (
          <li
            key={paso.numero}
            style={{ '--i': indice } as CSSProperties}
            className="relative flex escalonado animate-fila items-start gap-3 pb-3 last:pb-0"
          >
            {indice < pasos.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-6 bottom-0 left-3 w-px -translate-x-1/2 bg-input"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full',
                CLASES_TONO[tono],
              )}
            >
              <Icono className="size-3.5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 text-label">
              <span className="min-w-0">
                <span className="font-semibold">Cuota {paso.numero}</span>{' '}
                <span className="text-caption text-muted-foreground">
                  · vence <span className="cifra">{formatearFecha(paso.fechaVencimiento)}</span>
                </span>
              </span>
              <span className="whitespace-nowrap">
                <span className="cifra font-semibold">{formatearMoneda(paso.monto)}</span>{' '}
                <span className="text-caption text-muted-foreground">· {texto}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** «Al validar: …» en el diálogo; en el formulario, en condicional y solo informativa. */
export function AvisoVistaPrevia({
  vista,
  condicional = false,
}: {
  vista: VistaPrevia | null;
  condicional?: boolean;
}) {
  if (!vista) {
    return null;
  }
  if (vista.tipo === 'supera-saldo') {
    return (
      <p
        role="alert"
        className="flex items-start gap-2 rounded-md bg-estado-error-fondo px-3.5 py-3 text-label text-estado-error"
      >
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Supera el saldo pendiente ({formatearMoneda(vista.pendiente)}).
      </p>
    );
  }
  return (
    <p
      // En el formulario la frase sigue cada tecla del monto: sin región viva para no repetirla.
      role={condicional ? undefined : 'status'}
      className="flex items-start gap-2 rounded-md bg-estado-proceso-fondo px-3.5 py-3 text-label text-estado-proceso"
    >
      <ListChecks className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {condicional
        ? `Este pago cubriría: ${vista.fraseCondicional}.`
        : `Al validar: ${vista.frase}.`}
    </p>
  );
}
