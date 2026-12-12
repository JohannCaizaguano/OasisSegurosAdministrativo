import type { Cliente, Poliza } from '@oasis/shared';
import type { CSSProperties } from 'react';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Plazo } from '@/components/Plazo';
import { RamosApilados } from '@/components/RamosApilados';
import { iconoDeRamo } from '@/components/ramos';
import { Skeleton } from '@/components/ui/skeleton';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { tieneSeleccionTexto } from '@/lib/utils';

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

/** Póliza en mini tarjeta: toda ella abre su vista rápida, con la salida a su página (ADR-034). */
export function TarjetaPoliza({
  poliza,
  posicion,
  alAbrir,
}: {
  poliza: Poliza;
  posicion: number;
  alAbrir: () => void;
}) {
  const { icono: Icono } = iconoDeRamo(poliza.ramoCodigo);

  return (
    <li style={{ '--i': posicion } as CSSProperties} className="min-w-0 animate-fila escalonado">
      <button
        type="button"
        onClick={(evento) => {
          if (!tieneSeleccionTexto(evento.currentTarget)) {
            alAbrir();
          }
        }}
        aria-label={`Ver la póliza ${poliza.numero}`}
        className="tarjeta-interactiva flex h-full w-full flex-col gap-2.5 rounded-lg bg-card p-3.5 text-left select-text shadow-sm"
      >
        <span className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-foreground"
          >
            <Icono className="size-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="cifra block truncate text-label font-semibold text-link underline-offset-3 hover:underline">
              {poliza.numero}
            </span>
            <span className="block truncate text-caption text-muted-foreground">
              {poliza.ramo} · <span>{poliza.aseguradoraNombre ?? '—'}</span>
            </span>
          </span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          <EstadoInsignia dominio="poliza" estado={poliza.estado} />
          {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
        </span>
        <span className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
          <span className="grid gap-0.5">
            <span className="cifra text-label font-semibold">
              {formatearMoneda(poliza.primaTotal)}
            </span>
            <span className="cifra text-caption text-muted-foreground">
              Saldo {formatearMoneda(poliza.saldo)}
            </span>
          </span>
          {poliza.estado === 'VIGENTE' ? (
            <Plazo fecha={poliza.fechaFin} />
          ) : (
            <span className="cifra text-caption text-muted-foreground">
              Hasta {formatearFecha(poliza.fechaFin)}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
