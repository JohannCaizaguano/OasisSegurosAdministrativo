import type { IndicadoresPersonal } from '@oasis/shared';
import {
  ArrowRight,
  CalendarClock,
  CircleCheck,
  FileCheck2,
  TriangleAlert,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { formatearMoneda } from '@/lib/format';
import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

import { IconoCaja } from './TarjetaPanel';

const UNA_CIFRA = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });

function plural(cantidad: number, singular: string, varias: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : varias}`;
}

/**
 * Cifra que filtra (DESIGN.md §Cifras que filtran): lleva a su lista. La cifra cuenta hasta su
 * valor, pero el lector de pantalla oye el valor exacto desde el primer cuadro.
 */
function Cifra({
  titulo,
  valor,
  formato = String,
  enlace,
  Icono,
  ficha,
  alerta = false,
  indice,
}: {
  titulo: string;
  valor: number;
  formato?: (valor: number) => string;
  enlace: string;
  Icono: LucideIcon;
  ficha: ReactNode;
  alerta?: boolean;
  indice: number;
}) {
  const mostrado = useCifraAnimada(valor) ?? valor;
  const exacto = formato(valor);

  return (
    <div className="escalonado min-w-0 animate-panel" style={{ '--i': indice } as CSSProperties}>
      <Link
        viewTransition
        to={enlace}
        className="group tarjeta-interactiva flex h-full flex-col gap-1.5 rounded-lg bg-card p-3.5 shadow-sm riel:p-4"
      >
        <span className="flex items-center gap-2.5">
          <IconoCaja
            Icono={Icono}
            tamano="sm"
            className={cn(alerta && 'bg-estado-error-fondo text-estado-error')}
          />
          {/* A 360 px la etiqueta envuelve en dos líneas: nunca se recorta (DESIGN.md §Cifras). */}
          <span className="min-w-0 flex-1 text-balance text-label leading-tight text-muted-foreground">
            {titulo}
          </span>
          <ArrowRight
            aria-hidden="true"
            className="size-4 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 max-riel:hidden"
          />
        </span>
        <span
          className={cn(
            'cifra truncate text-[22px] leading-tight font-bold riel:text-2xl',
            alerta && 'text-estado-error',
          )}
        >
          <span aria-hidden="true">{formato(mostrado)}</span>
          <span className="sr-only">{exacto}</span>
        </span>
        {ficha}
      </Link>
    </div>
  );
}

function Ficha({ children, tono = 'neutro' }: { children: ReactNode; tono?: 'neutro' | 'error' }) {
  return (
    <span
      className={cn(
        'inline-flex w-fit max-w-full flex-wrap items-center gap-1 text-caption break-words',
        tono === 'error' ? 'font-semibold text-estado-error' : 'text-muted-foreground',
      )}
    >
      {children}
    </span>
  );
}

const entero = (valor: number) => String(Math.round(valor));

/** Franja de cifras del inicio; cada una con su contexto real y su lista detrás. */
export function CifrasPanel({
  polizas,
  polizasPorVencer30Dias,
  cartera,
  aseguradoras,
  ramos,
  indiceInicial,
}: {
  polizas: IndicadoresPersonal['polizas'];
  polizasPorVencer30Dias: number;
  cartera: IndicadoresPersonal['cartera'];
  aseguradoras: number;
  ramos: number;
  indiceInicial: number;
}) {
  const enMora = polizas.enMora > 0;
  const porCliente =
    polizas.clientesActivos > 0
      ? UNA_CIFRA.format(polizas.vigentes / polizas.clientesActivos)
      : '0';

  return (
    <div className="grid grid-cols-2 gap-3 riel:gap-4 lg:grid-cols-5 lg:gap-4">
      <Cifra
        titulo="Pólizas vigentes"
        valor={polizas.vigentes}
        formato={entero}
        enlace="/polizas?estado=VIGENTE"
        Icono={FileCheck2}
        indice={indiceInicial}
        ficha={<Ficha>En {plural(ramos, 'ramo', 'ramos')}</Ficha>}
      />
      <Cifra
        titulo="Pólizas por vencer (30 días)"
        valor={polizasPorVencer30Dias}
        formato={entero}
        enlace="/polizas?venceEnDias=30"
        Icono={CalendarClock}
        indice={indiceInicial + 1}
        ficha={
          <Ficha>
            {polizasPorVencer30Dias === 0 ? 'Ninguna próxima a vencer' : 'Próximas a renovar'}
          </Ficha>
        }
      />
      <Cifra
        titulo="Prima vigente"
        valor={Number(polizas.primaVigente)}
        formato={formatearMoneda}
        enlace="/polizas?estado=VIGENTE"
        Icono={Wallet}
        indice={indiceInicial + 2}
        ficha={<Ficha>Con {plural(aseguradoras, 'aseguradora', 'aseguradoras')}</Ficha>}
      />
      <Cifra
        titulo="Clientes activos"
        valor={polizas.clientesActivos}
        formato={entero}
        enlace="/clientes"
        Icono={Users}
        indice={indiceInicial + 3}
        ficha={<Ficha>{porCliente} pólizas por cliente</Ficha>}
      />
      <Cifra
        titulo="En mora"
        valor={polizas.enMora}
        formato={entero}
        enlace="/cartera?vista=VENCIDAS"
        Icono={TriangleAlert}
        alerta={enMora}
        indice={indiceInicial + 4}
        ficha={
          enMora ? (
            <Ficha tono="error">{formatearMoneda(cartera.vencida)} vencido</Ficha>
          ) : (
            <Ficha>
              <CircleCheck className="size-3.5 shrink-0" aria-hidden="true" />
              Ninguna atrasada
            </Ficha>
          )
        }
      />
    </div>
  );
}
