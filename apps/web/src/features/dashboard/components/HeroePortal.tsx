import { fechaEnGuayaquil } from '@oasis/shared';
import { ArrowRight, CircleCheck, Clock, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { Button } from '@/components/ui/button';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

import {
  avanceDe,
  centavosDe,
  diasHasta,
  type PolizaCliente,
  type Urgente,
} from '../portal-cliente';

const CLASES_ACCION_CONTORNO =
  'border border-sidebar-foreground/30 bg-transparent text-sidebar-foreground shadow-none hover:border-sidebar-foreground/60 hover:bg-sidebar-accent';

const RADIO = 44;

function prefiereMenosMovimiento(): boolean {
  return (
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** El monto cuenta hasta su valor; el lector de pantalla recibe la cifra exacta una sola vez. */
function MontoHeroe({ centavos }: { centavos: number }) {
  const exacto = formatearMoneda(centavos / 100);
  const mostrado = useCifraAnimada(centavos / 100);
  return (
    <p className="cifra text-heroe font-bold text-sidebar-primary riel:text-[40px]">
      <span className="sr-only">{exacto}</span>
      <span aria-hidden="true">{formatearMoneda(mostrado ?? centavos / 100)}</span>
    </p>
  );
}

/**
 * Anillo de lo pagado de la póliza urgente: el trazo dorado se dibuja al cargar (Web Animations,
 * sin keyframes propios) mientras la cifra cuenta. Con movimiento reducido queda quieto.
 */
function AnilloAvance({ poliza }: { poliza: PolizaCliente }) {
  const avance = avanceDe(poliza);
  const trazo = useRef<SVGCircleElement>(null);
  const mostrado = useCifraAnimada(avance) ?? avance;

  useEffect(() => {
    const circulo = trazo.current;
    if (!circulo || typeof circulo.animate !== 'function' || prefiereMenosMovimiento()) {
      return;
    }
    const animacion = circulo.animate(
      [{ strokeDashoffset: 100 }, { strokeDashoffset: 100 - avance }],
      { duration: 1100, delay: 200, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'backwards' },
    );
    return () => animacion.cancel();
  }, [avance]);

  return (
    <div
      data-testid="anillo-avance"
      data-avance={avance}
      className="relative grid size-[88px] shrink-0 place-items-center min-[1100px]:size-[132px]"
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={RADIO}
          fill="none"
          strokeWidth="7"
          className="stroke-sidebar-foreground/12"
        />
        {avance > 0 ? (
          <circle
            ref={trazo}
            cx="50"
            cy="50"
            r={RADIO}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - avance}
            className="stroke-sidebar-primary"
          />
        ) : null}
      </svg>
      <span className="sr-only">
        {avance} % pagado de la póliza {poliza.numero}
      </span>
      <span aria-hidden="true" className="flex flex-col items-center leading-none">
        <span className="cifra text-[22px] font-bold text-sidebar-primary min-[1100px]:text-[32px]">
          {Math.round(mostrado)} %
        </span>
        <span className="mt-1 text-mini text-sidebar-muted">pagado</span>
      </span>
    </div>
  );
}

/** Al día no hay avance que medir: un sello quieto con la marca de verificación. */
function SelloAlDia() {
  return (
    <div
      aria-hidden="true"
      className="grid size-[88px] shrink-0 animate-pop place-items-center rounded-full shadow-[inset_0_0_0_6px_var(--sidebar-primary)] min-[1100px]:size-[132px]"
    >
      <CircleCheck className="size-9 text-sidebar-primary min-[1100px]:size-12" />
    </div>
  );
}

/** Cuánto falta o cuánto pasó, en texto, con el tono de la noche. */
function PlazoNoche({ fecha, vencida }: { fecha: string; vencida: boolean }) {
  const dias = diasHasta(fecha, fechaEnGuayaquil(new Date()));
  const n = Math.abs(dias);
  const plural = n === 1 ? 'día' : 'días';
  const texto =
    dias < 0 ? `Venció hace ${n} ${plural}` : dias === 0 ? 'Vence hoy' : `Vence en ${n} ${plural}`;
  const Icono = vencida ? TriangleAlert : Clock;
  return (
    <span
      className={cn(
        'flex flex-wrap items-center gap-x-1.5 text-label font-semibold',
        vencida ? 'text-alerta-noche' : 'text-sidebar-foreground',
      )}
    >
      <Icono aria-hidden="true" className="size-4 shrink-0" />
      <span className="whitespace-nowrap">{texto} ·</span>
      <span className="cifra font-normal whitespace-nowrap">{formatearFecha(fecha)}</span>
    </span>
  );
}

function Contexto({ poliza }: { poliza: PolizaCliente }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-label text-sidebar-foreground">
      <RamoEtiqueta codigo={poliza.ramoCodigo} nombre={poliza.ramo} />
      <span aria-hidden="true" className="text-sidebar-muted">
        ·
      </span>
      <span className="cifra">{poliza.numero}</span>
    </p>
  );
}

/** Cada pieza entra en su turno: insignia, título, contexto, monto, frase y acciones. */
function Turno({ i, children, className }: { i: number; children: ReactNode; className?: string }) {
  return (
    <div style={{ '--i': i } as CSSProperties} className={cn('animate-fila escalonado', className)}>
      {children}
    </div>
  );
}

function polizaDe(urgente: Urgente): PolizaCliente | null {
  if (urgente.tipo === 'AL_DIA') {
    return null;
  }
  return urgente.poliza;
}

/**
 * Héroe del portal (DESIGN.md, signature): lo más urgente primero. Cuota vencida, pago en
 * validación, próxima cuota o, si no hay nada, un estado tranquilo. A la derecha, el anillo con lo
 * pagado de esa póliza.
 */
export function HeroePortal({ urgente }: { urgente: Urgente }) {
  const hayPendiente = urgente.tipo !== 'AL_DIA';
  const irAPagos = urgente.tipo === 'EN_VALIDACION';
  const poliza = polizaDe(urgente);
  const primeraVencida =
    urgente.tipo === 'VENCIDA'
      ? urgente.poliza.cuotas
          .filter((cuota) => cuota.estado === 'VENCIDA')
          .map((cuota) => cuota.fechaVencimiento)
          .sort()[0]
      : undefined;

  return (
    <section
      data-superficie="noche"
      data-testid="heroe-portal"
      data-urgente={urgente.tipo}
      aria-labelledby="heroe-titulo"
      className="grid animate-panel grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-4 rounded-xl bg-sidebar bg-[image:var(--night-glow)] p-[18px] text-sidebar-foreground shadow-noche riel:p-7 min-[1100px]:gap-x-10"
    >
      <div className="flex min-w-0 flex-col gap-2">
        {urgente.tipo === 'VENCIDA' ? (
          <>
            <Turno i={0}>
              <EstadoInsignia dominio="cuota" estado="VENCIDA" />
            </Turno>
            <Turno i={1}>
              <h2 id="heroe-titulo" className="font-sans text-cuerpo font-normal">
                {urgente.cuotas > 1 ? `${urgente.cuotas} cuotas vencidas` : 'Cuota vencida'}
              </h2>
              <Contexto poliza={urgente.poliza} />
            </Turno>
            <Turno i={2}>
              <MontoHeroe centavos={urgente.centavos} />
              {primeraVencida ? <PlazoNoche fecha={primeraVencida} vencida /> : null}
            </Turno>
          </>
        ) : urgente.tipo === 'EN_VALIDACION' ? (
          <>
            <Turno i={0}>
              <EstadoInsignia dominio="pago" estado="REGISTRADO" />
            </Turno>
            <Turno i={1}>
              <h2 id="heroe-titulo" className="font-sans text-cuerpo font-normal">
                Pago de la póliza {urgente.pago.numeroPoliza ?? ''} ·{' '}
                <span className="cifra">{formatearFecha(urgente.pago.fechaPago)}</span>
              </h2>
              {urgente.poliza ? <Contexto poliza={urgente.poliza} /> : null}
            </Turno>
            <Turno i={2}>
              <MontoHeroe centavos={centavosDe(urgente.pago.monto)} />
            </Turno>
          </>
        ) : urgente.tipo === 'PROXIMA' ? (
          <>
            <Turno i={0}>
              <EstadoInsignia dominio="cuota" estado={urgente.cuota.estado} />
            </Turno>
            <Turno i={1}>
              <h2 id="heroe-titulo" className="font-sans text-cuerpo font-normal">
                Próxima cuota · cuota {urgente.cuota.numero}
              </h2>
              <Contexto poliza={urgente.poliza} />
            </Turno>
            <Turno i={2}>
              <MontoHeroe centavos={centavosDe(urgente.cuota.pendiente)} />
              <PlazoNoche fecha={urgente.cuota.fechaVencimiento} vencida={false} />
            </Turno>
          </>
        ) : (
          <>
            <Turno i={0}>
              <h2 id="heroe-titulo" className="font-sans text-title font-bold riel:text-[24px]">
                Está al día
              </h2>
            </Turno>
          </>
        )}
      </div>

      <div className="row-span-1 flex items-start justify-end min-[1100px]:row-span-2 min-[1100px]:items-center">
        {poliza ? <AnilloAvance poliza={poliza} /> : <SelloAlDia />}
      </div>

      <Turno i={3} className="col-span-2 grid gap-4 min-[1100px]:col-span-1">
        <p className="max-w-[52ch] text-cuerpo text-sidebar-foreground">
          {urgente.tipo === 'VENCIDA' ? (
            'Comuníquese con Oasis Seguros para ponerse al día.'
          ) : urgente.tipo === 'EN_VALIDACION' ? (
            'Oasis Seguros está revisando este pago. Aquí verá el resultado.'
          ) : urgente.tipo === 'PROXIMA' ? (
            <>
              Su próxima cuota vence el{' '}
              <span className="cifra">{formatearFecha(urgente.cuota.fechaVencimiento)}</span>.
            </>
          ) : (
            'No tiene cuotas pendientes ni pagos en revisión.'
          )}
        </p>
        <div className="grid grid-cols-2 gap-2 min-[480px]:flex">
          <Button asChild variant="dorado" className="group min-h-12 font-bold">
            <Link
              viewTransition
              to={
                irAPagos
                  ? '/portal#pagos'
                  : poliza
                    ? `/portal/polizas/${poliza.id}`
                    : '/portal/polizas'
              }
            >
              {irAPagos ? 'Ver mis pagos' : hayPendiente ? 'Ver mi póliza' : 'Ver mis pólizas'}
              <ArrowRight
                aria-hidden="true"
                className="transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </Link>
          </Button>
          <Button
            asChild
            variant="secondary"
            className={`min-h-12 transition-[transform,background-color,border-color] duration-150 ${CLASES_ACCION_CONTORNO}`}
          >
            <Link viewTransition to={irAPagos ? '/portal/polizas' : '/portal#pagos'}>
              {irAPagos ? 'Ver mis pólizas' : 'Ver mis pagos'}
            </Link>
          </Button>
        </div>
      </Turno>
    </section>
  );
}
