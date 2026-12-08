import type { ReciboDetalle } from '@oasis/shared';
import { Ban, Check, Circle, Clock, ExternalLink, X } from 'lucide-react';

import { LineaTiempo, type PasoLineaTiempo } from '@/components/LineaTiempo';
import { formatearFechaHoraEcuador } from '@/lib/format';

const MAX_ERROR = 160;

const COMPLETADO = { estado: 'Completado', tono: 'exito', icono: Check } as const;
const EN_CURSO = { estado: 'En curso', tono: 'proceso', icono: Clock } as const;
const PENDIENTE = { estado: 'Pendiente', tono: 'neutro', icono: Circle } as const;

function resumir(texto: string): string {
  return texto.length > MAX_ERROR ? `${texto.slice(0, MAX_ERROR)}…` : texto;
}

function pasoFinal(recibo: ReciboDetalle): PasoLineaTiempo {
  switch (recibo.estado) {
    case 'ANCLADO':
      return {
        titulo: 'Anclado',
        ...COMPLETADO,
        fecha: recibo.ancladoEn ? formatearFechaHoraEcuador(recibo.ancladoEn) : null,
      };
    case 'ENVIADO':
      return { titulo: 'Anclado', ...EN_CURSO };
    case 'FALLIDO':
      return {
        titulo: 'Fallido',
        estado: `Sin anclar tras ${recibo.intentos} intentos`,
        tono: 'error',
        icono: X,
        detalle: recibo.ultimoError ? (
          <span className="mt-1 block break-words text-estado-error">
            {resumir(recibo.ultimoError)}
          </span>
        ) : null,
      };
    case 'ANULADO':
      return {
        titulo: 'Anulado',
        estado: recibo.ancladoEn ? 'Anulado tras anclarse' : 'Anulado',
        fecha: recibo.anuladoEn ? formatearFechaHoraEcuador(recibo.anuladoEn) : null,
        tono: 'neutro',
        icono: Ban,
      };
    default:
      return { titulo: 'Anclado', ...PENDIENTE };
  }
}

function pasosDe(recibo: ReciboDetalle): PasoLineaTiempo[] {
  const enviado: PasoLineaTiempo = recibo.enviadoEn
    ? {
        titulo: 'Enviado',
        ...COMPLETADO,
        fecha: formatearFechaHoraEcuador(recibo.enviadoEn),
      }
    : { titulo: 'Enviado', ...(recibo.estado === 'PENDIENTE_ANCLAJE' ? EN_CURSO : PENDIENTE) };
  return [
    { titulo: 'Creado', ...COMPLETADO, fecha: formatearFechaHoraEcuador(recibo.creadoEn) },
    enviado,
    pasoFinal(recibo),
  ];
}

/** HU-24 (D9): creado, enviado y anclado o fallido, con el enlace a la transacción. */
export function LineaTiempoAnclaje({ recibo }: { recibo: ReciboDetalle }) {
  return (
    <div className="grid gap-3">
      {/* Los pasos entran en secuencia, del creado al final, para leerse como un recorrido. */}
      <div className="[&_li]:animate-fila [&_li:nth-child(2)]:[animation-delay:140ms] [&_li:nth-child(3)]:[animation-delay:280ms] [&_li>span:first-child]:animate-dialogo [&_li:nth-child(2)>span:first-child]:[animation-delay:200ms] [&_li:nth-child(3)>span:first-child]:[animation-delay:340ms]">
        <LineaTiempo etiqueta="Línea de tiempo del anclaje" pasos={pasosDe(recibo)} />
      </div>
      {recibo.explorerUrl ? (
        <a
          className="inline-flex min-h-control items-center gap-1.5 self-start font-semibold text-link underline underline-offset-3 hover:decoration-2"
          href={recibo.explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Ver transacción
          <ExternalLink className="size-4" aria-hidden="true" />
          <span className="sr-only">(se abre en una pestaña nueva)</span>
        </a>
      ) : null}
    </div>
  );
}
