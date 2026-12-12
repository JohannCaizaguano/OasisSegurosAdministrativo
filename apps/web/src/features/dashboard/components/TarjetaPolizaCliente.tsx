import { ChevronDown, CircleAlert } from 'lucide-react';
import { useId, useState, type CSSProperties } from 'react';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { presentacionDe } from '@/components/estados';
import { Plazo } from '@/components/Plazo';
import { iconoDeRamo } from '@/components/ramos';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn, tieneSeleccionTexto } from '@/lib/utils';

import { avanceDe, proximaCuotaDe, type PolizaCliente } from '../portal-cliente';
import { Desplegable } from './Desplegable';
import { PuntoEstado } from './PuntoEstado';
import { TEXTO_TONO } from './tonos';

/** Cuotas como línea de tiempo: un punto por estado (icono y tono), el monto y el estado en texto. */
function Cuotas({ poliza, abierta }: { poliza: PolizaCliente; abierta: boolean }) {
  const pagadas = poliza.cuotas.filter((cuota) => cuota.estado === 'PAGADA').length;

  return (
    <div className="grid gap-3 border-t border-border px-4 pt-4 pb-5">
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
        <span>
          Vigencia{' '}
          <span className="cifra text-foreground">
            {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
          </span>
        </span>
        <span>
          <span className="cifra text-foreground">
            {pagadas} de {poliza.cuotas.length}
          </span>{' '}
          cuotas pagadas
        </span>
      </p>
      <ul aria-label={`Cuotas de la póliza ${poliza.numero}`} className="m-0 grid list-none p-0">
        {poliza.cuotas.map((cuota, indice) => {
          const { tono, icono: Icono, texto } = presentacionDe('cuota', cuota.estado);
          const ultima = indice === poliza.cuotas.length - 1;
          return (
            <li
              key={cuota.numero}
              style={{ '--i': indice } as CSSProperties}
              className={cn(
                'relative flex items-start gap-3 pb-3.5 last:pb-0',
                abierta && 'animate-fila escalonado',
              )}
            >
              {ultima ? null : (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-7 bottom-0.5 left-[11px] w-0.5 rounded-full',
                    cuota.estado === 'PAGADA' ? 'bg-estado-exito/35' : 'bg-border',
                  )}
                />
              )}
              <PuntoEstado tono={tono} icono={Icono} />
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pt-0.5">
                <span className="flex min-w-0 flex-col">
                  <span className="text-label font-semibold">
                    Cuota {cuota.numero}{' '}
                    <span className="cifra font-normal text-muted-foreground">
                      · {formatearFecha(cuota.fechaVencimiento)}
                    </span>
                  </span>
                  <span
                    data-estado={cuota.estado}
                    className={cn('text-caption font-semibold', TEXTO_TONO[tono])}
                  >
                    {texto}
                  </span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="cifra text-label font-semibold">
                    {formatearMoneda(cuota.valor)}
                  </span>
                  {cuota.estado === 'PAGADA' || cuota.pendiente === cuota.valor ? null : (
                    <span className="cifra text-caption text-muted-foreground">
                      pendiente {formatearMoneda(cuota.pendiente)}
                    </span>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Una póliza del cliente: ramo, avance de lo pagado y próxima cuota; al tocarla muestra sus cuotas. */
export function TarjetaPolizaCliente({
  poliza,
  indice = 0,
}: {
  poliza: PolizaCliente;
  indice?: number;
}) {
  const [abierta, setAbierta] = useState(false);
  const idCuotas = useId();
  const avance = avanceDe(poliza);
  const proxima = proximaCuotaDe(poliza);
  const { icono: IconoRamo, clave } = iconoDeRamo(poliza.ramoCodigo);

  return (
    <li style={{ '--i': indice } as CSSProperties} className="animate-fila escalonado">
      {/* El recorte va adentro: la sombra elevada de la tarjeta queda fuera de su caja. */}
      <div className="tarjeta-interactiva rounded-lg bg-card shadow-sm">
        <div className="overflow-hidden rounded-lg">
          <button
            type="button"
            aria-expanded={abierta}
            aria-controls={idCuotas}
            onClick={(evento) => {
              if (!tieneSeleccionTexto(evento.currentTarget)) {
                setAbierta((valor) => !valor);
              }
            }}
            className="group grid w-full touch-manipulation gap-3.5 p-4 text-left select-text riel:p-[18px]"
          >
            <span className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-[10px] bg-secondary text-foreground transition-colors duration-150 group-hover:bg-primary group-hover:text-primary-foreground"
              >
                <IconoRamo data-ramo={clave} className="size-5" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-title font-bold break-words transition-colors duration-150 group-hover:text-link">
                  {poliza.ramo}
                </span>
                <span className="text-label break-words text-muted-foreground">
                  <span className="cifra">{poliza.numero}</span> · {poliza.aseguradora}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <EstadoInsignia dominio="poliza" estado={poliza.estado} />
                  {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
                </span>
              </span>
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
              >
                <ChevronDown
                  className={cn(
                    'size-[18px] transition-transform duration-250 ease-[var(--ease-cajon)]',
                    abierta && 'rotate-180',
                  )}
                />
              </span>
            </span>

            <span className="grid gap-2">
              <span className="flex items-baseline justify-between gap-3 text-label">
                <span className="cifra">
                  Pagado <span className="font-semibold">{formatearMoneda(poliza.pagado)}</span> de{' '}
                  {formatearMoneda(poliza.primaTotal)}
                </span>
                <span className="cifra font-bold">{avance} %</span>
              </span>
              <span
                aria-hidden="true"
                className="block h-2 overflow-hidden rounded-full bg-secondary"
              >
                <span
                  data-testid="avance-poliza"
                  data-avance={avance}
                  style={{
                    transform: `scaleX(${avance / 100})`,
                    animationDelay: `${120 + indice * 40}ms`,
                  }}
                  className="block h-full origin-left animate-crecer-x rounded-full bg-primary"
                />
              </span>
            </span>

            {proxima ? (
              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md bg-background px-3 py-2.5 text-label">
                <span>
                  Próxima cuota{' '}
                  <span className="cifra font-semibold">{formatearMoneda(proxima.pendiente)}</span>{' '}
                  <span className="cifra text-muted-foreground">
                    · {formatearFecha(proxima.fechaVencimiento)}
                  </span>
                </span>
                <Plazo fecha={proxima.fechaVencimiento} />
              </span>
            ) : poliza.estado === 'VIGENTE' ? (
              <span className="text-label text-muted-foreground">
                Todas sus cuotas están pagadas.
              </span>
            ) : null}

            {poliza.enMora ? (
              <span className="flex items-start gap-2 rounded-md bg-estado-error-fondo px-3 py-2.5 text-label text-estado-error">
                <CircleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
                <span>
                  Tiene una cuota vencida. Comuníquese con Oasis Seguros para ponerse al día.
                </span>
              </span>
            ) : null}

            <span className="text-label font-semibold text-link select-none">
              {abierta ? 'Ocultar cuotas' : `Ver cuotas (${poliza.cuotas.length})`}
            </span>
          </button>
          <Desplegable id={idCuotas} abierto={abierta}>
            <Cuotas poliza={poliza} abierta={abierta} />
          </Desplegable>
        </div>
      </div>
    </li>
  );
}
