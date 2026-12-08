import type { SolicitudTitular } from '@oasis/shared';
import type { ReactNode } from 'react';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { formatearSoloFecha } from '@/lib/format';

import { ETIQUETAS_TIPO } from '../etiquetas';
import { VencimientoSolicitud } from './VencimientoSolicitud';

const ESTADO_EN_PALABRAS = {
  PENDIENTE: 'pendiente',
  RESUELTA: 'resuelta',
  RECHAZADA: 'rechazada',
} as const;

/** Una fila del listado y de la ficha: plazo, estado y las acciones que recibe. */
export function FilaSolicitud({
  solicitud,
  acciones,
}: {
  solicitud: SolicitudTitular;
  acciones?: ReactNode;
}) {
  return (
    <li
      aria-label={`Solicitud de ${ETIQUETAS_TIPO[solicitud.tipo].toLowerCase()} de ${solicitud.clienteNombre}, ${ESTADO_EN_PALABRAS[solicitud.estado]}`}
      className="flex flex-wrap items-start justify-between gap-3 py-3"
    >
      <div className="grid min-w-0 gap-1">
        <p className="text-label font-semibold">{solicitud.clienteNombre}</p>
        <p className="text-caption text-muted-foreground">
          {ETIQUETAS_TIPO[solicitud.tipo]} · Recibida el{' '}
          <span className="cifra">{formatearSoloFecha(solicitud.recibidaEn)}</span>
        </p>
        <VencimientoSolicitud solicitud={solicitud} />
        {solicitud.detalleCliente ? (
          <p className="text-caption break-words whitespace-pre-line text-muted-foreground">
            <span className="font-medium text-foreground">Detalle del cliente:</span>{' '}
            {solicitud.detalleCliente}
          </p>
        ) : null}
        {solicitud.nota ? (
          <p className="text-caption break-words whitespace-pre-line text-muted-foreground">
            <span className="font-medium text-foreground">Respuesta del personal:</span>{' '}
            {solicitud.nota}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <EstadoInsignia dominio="solicitud" estado={solicitud.estado} />
        {acciones}
      </div>
    </li>
  );
}
