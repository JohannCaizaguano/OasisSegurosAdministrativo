import { fechaEnGuayaquil, type IndicadoresCliente } from '@oasis/shared';
import { CalendarClock, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Plazo } from '@/components/Plazo';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import {
  centavosDe,
  pagadoEnElAnio,
  proximoVencimientoDe,
  type PolizaCliente,
} from '../portal-cliente';

function Cifra({
  i,
  a,
  icono: Icono,
  titulo,
  valor,
  detalle,
}: {
  i: number;
  a: string;
  icono: LucideIcon;
  titulo: string;
  valor: ReactNode;
  detalle: ReactNode;
}) {
  return (
    <li
      style={{ '--i': i } as CSSProperties}
      className="min-w-[78%] shrink-0 snap-start animate-fila escalonado min-[520px]:min-w-0 min-[520px]:shrink"
    >
      <Link
        viewTransition
        to={a}
        className="group tarjeta-interactiva flex h-full min-h-[104px] items-start gap-3 rounded-lg bg-card p-4 shadow-sm"
      >
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-secondary text-foreground transition-colors duration-150 group-hover:bg-primary group-hover:text-primary-foreground"
        >
          <Icono className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-label text-muted-foreground">{titulo}</span>
          <span className="cifra text-title font-bold">{valor}</span>
          <span className="text-caption text-muted-foreground">{detalle}</span>
        </span>
      </Link>
    </li>
  );
}

/**
 * Tres cifras bajo el héroe (lo pagado en el año, las pólizas vigentes y el próximo vencimiento),
 * cada una lleva a su sección. En el teléfono es una fila que se desliza con imán.
 */
export function ResumenPortal({
  polizas,
  pagosPorMes,
}: {
  polizas: PolizaCliente[];
  pagosPorMes: IndicadoresCliente['pagosPorMes'];
}) {
  const anio = pagadoEnElAnio(pagosPorMes);
  const vigentes = polizas.filter((poliza) => poliza.estado === 'VIGENTE');
  const prima = vigentes.reduce((suma, poliza) => suma + centavosDe(poliza.primaTotal), 0);
  const proximo = proximoVencimientoDe(polizas, fechaEnGuayaquil(new Date()));

  return (
    <ul
      aria-label="Resumen de su cuenta"
      className="sin-barra -mx-4 my-0 flex list-none scroll-px-4 gap-2.5 overflow-x-auto overscroll-x-contain px-4 py-1 [scroll-snap-type:x_mandatory] min-[520px]:mx-0 min-[520px]:grid min-[520px]:grid-cols-3 min-[520px]:overflow-visible min-[520px]:px-0"
    >
      <Cifra
        i={0}
        a="/#pagos"
        icono={Wallet}
        titulo={`Pagado en ${anio.anio}`}
        valor={formatearMoneda(anio.centavos / 100)}
        detalle={
          anio.pagos === 0
            ? 'Sin pagos validados aún'
            : `${anio.pagos} ${anio.pagos === 1 ? 'pago validado' : 'pagos validados'}`
        }
      />
      <Cifra
        i={1}
        a="/#polizas"
        icono={ShieldCheck}
        titulo="Pólizas vigentes"
        valor={vigentes.length}
        detalle={
          <>
            Prima <span className="cifra">{formatearMoneda(prima / 100)}</span>
          </>
        }
      />
      <Cifra
        i={2}
        a="/#polizas"
        icono={CalendarClock}
        titulo="Próximo vencimiento"
        valor={proximo ? formatearFecha(proximo.cuota.fechaVencimiento) : 'Ninguno'}
        detalle={
          proximo ? (
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="cifra">{formatearMoneda(proximo.cuota.pendiente)}</span>
              <Plazo fecha={proximo.cuota.fechaVencimiento} />
            </span>
          ) : (
            'No tiene cuotas por vencer'
          )
        }
      />
    </ul>
  );
}
