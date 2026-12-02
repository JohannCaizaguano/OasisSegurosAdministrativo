import type { Cliente, Poliza } from '@oasis/shared';
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Plazo } from '@/components/Plazo';
import { RamosApilados } from '@/components/RamosApilados';
import { iconoDeRamo } from '@/components/ramos';
import { Skeleton } from '@/components/ui/skeleton';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { usePolizasDelCliente } from '../hooks';

/** Ramos apilados con el número de pólizas, o «Sin pólizas». */
export function PolizasEnFila({ cliente }: { cliente: Cliente }) {
  const consulta = usePolizasDelCliente(cliente);

  if (!cliente.tienePolizas) {
    return (
      <span className="text-caption whitespace-nowrap text-muted-foreground">Sin pólizas</span>
    );
  }
  if (!consulta.data) {
    return <Skeleton className="h-7 w-20 rounded-full" />;
  }
  const ramos = [
    ...new Map(
      consulta.data.data.map((poliza) => [
        poliza.ramoCodigo,
        { codigo: poliza.ramoCodigo, nombre: poliza.ramo },
      ]),
    ).values(),
  ];
  return <RamosApilados ramos={ramos} totalPolizas={consulta.data.meta.total} />;
}

/** Póliza en mini tarjeta: toda ella lleva a la póliza. */
export function TarjetaPoliza({ poliza, posicion }: { poliza: Poliza; posicion: number }) {
  const { icono: Icono } = iconoDeRamo(poliza.ramoCodigo);

  return (
    <li
      style={{ '--i': posicion } as CSSProperties}
      className="tarjeta-interactiva relative flex min-w-0 animate-fila flex-col gap-2.5 rounded-lg bg-card p-3.5 shadow-sm escalonado"
    >
      <div className="flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-foreground">
          <Icono aria-hidden="true" className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          {/* El enlace se estira sobre la tarjeta: toda ella lleva a la póliza. */}
          <Link
            viewTransition
            to={`/polizas/${poliza.id}`}
            className="cifra block truncate text-label font-semibold text-link underline-offset-3 after:absolute after:inset-0 after:rounded-lg hover:underline"
          >
            {poliza.numero}
          </Link>
          <p className="truncate text-caption text-muted-foreground">
            {poliza.ramo} · <span>{poliza.aseguradoraNombre ?? '—'}</span>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <EstadoInsignia dominio="poliza" estado={poliza.estado} />
        {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
        <span className="cifra text-label font-semibold">{formatearMoneda(poliza.primaTotal)}</span>
        {poliza.estado === 'VIGENTE' ? (
          <Plazo fecha={poliza.fechaFin} />
        ) : (
          <span className="cifra text-caption text-muted-foreground">
            Hasta {formatearFecha(poliza.fechaFin)}
          </span>
        )}
      </div>
    </li>
  );
}
