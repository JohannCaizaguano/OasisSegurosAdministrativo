import type { Pago } from '@oasis/shared';
import { Check, Circle, Clock, X, type LucideIcon } from 'lucide-react';

import type { CSSProperties } from 'react';

import type { Tono } from '@/components/estados';
import { formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { PuntoEstado } from './PuntoEstado';

interface Paso {
  titulo: string;
  estado: string;
  tono: Tono;
  icono: LucideIcon;
  fecha?: string | null;
  motivo?: string | null;
}

function pasosDe(pago: Pago): Paso[] {
  const registrado: Paso = {
    titulo: 'Registrado',
    estado: 'Completado',
    tono: 'exito',
    icono: Check,
    fecha: pago.createdAt,
  };
  if (pago.estado === 'REGISTRADO') {
    return [
      registrado,
      {
        titulo: 'En revisión por Oasis Seguros',
        estado: 'En curso',
        tono: 'proceso',
        icono: Clock,
      },
      { titulo: 'Resultado', estado: 'Pendiente', tono: 'neutro', icono: Circle },
    ];
  }
  const revision: Paso = {
    titulo: 'En revisión por Oasis Seguros',
    estado: 'Completado',
    tono: 'exito',
    icono: Check,
  };
  if (pago.estado === 'VALIDADO') {
    return [
      registrado,
      revision,
      {
        titulo: 'Validado · recibo verificable',
        estado: 'Completado',
        tono: 'exito',
        icono: Check,
        fecha: pago.validadoEn,
      },
    ];
  }
  return [
    registrado,
    revision,
    {
      titulo: 'Rechazado',
      estado: 'Rechazado',
      tono: 'error',
      icono: X,
      fecha: pago.rechazadoEn,
      motivo: pago.motivoRechazo,
    },
  ];
}

/**
 * Los tres pasos de un pago para el cliente (DESIGN.md §Seguimiento del pago): el estado va en
 * texto, no solo en color e icono. El paso en curso late en opacidad y es el `aria-current`.
 */
export function SeguimientoPago({ pago }: { pago: Pago }) {
  const pasos = pasosDe(pago);
  return (
    <ol aria-label="Seguimiento del pago" className="m-0 grid list-none p-0">
      {pasos.map(({ titulo, estado, tono, icono: Icono, fecha, motivo }, indice) => {
        const enCurso = estado === 'En curso';
        const siguienteHecho =
          pasos[indice + 1]?.tono === 'exito' || pasos[indice + 1]?.tono === 'error';
        return (
          <li
            key={titulo}
            aria-current={enCurso ? 'step' : undefined}
            style={{ '--i': indice } as CSSProperties}
            className="relative flex animate-fila items-start gap-3 pb-4 escalonado last:pb-0"
          >
            {indice < pasos.length - 1 ? (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-7 bottom-1 left-[11px] w-0.5 origin-top animate-crecer-y rounded-full escalonado',
                  siguienteHecho ? 'bg-estado-exito/40' : 'bg-border',
                )}
                style={{ '--i': indice + 1 } as CSSProperties}
              />
            ) : null}
            <PuntoEstado
              tono={tono}
              icono={Icono}
              className={cn(
                enCurso &&
                  'ring-4 ring-estado-proceso-fondo motion-safe:animate-[pulse_2s_ease-in-out_infinite]',
              )}
            />
            <span className="min-w-0 pt-0.5 text-label">
              <span className="block font-semibold break-words">{titulo}</span>
              <span
                className={cn('block', enCurso ? 'text-estado-proceso' : 'text-muted-foreground')}
              >
                {estado}
                {fecha ? (
                  <>
                    {' '}
                    · <span className="cifra">{formatearSoloFecha(fecha)}</span>
                  </>
                ) : null}
              </span>
              {motivo ? (
                <span className="mt-1.5 block rounded-md bg-estado-error-fondo px-3 py-2 break-words text-estado-error">
                  <span className="font-semibold">Motivo del rechazo: </span>
                  {motivo}
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
