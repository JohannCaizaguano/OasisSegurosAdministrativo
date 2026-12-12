import { ETIQUETAS_METODO_PAGO, type PagoCliente } from '@oasis/shared';
import { ChevronDown, Printer, ShieldCheck } from 'lucide-react';
import { useId, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { presentacionDe } from '@/components/estados';
import { Button } from '@/components/ui/button';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn, tieneSeleccionTexto } from '@/lib/utils';

import { agruparPorMes, centavosDe, type GrupoMes } from '../portal-cliente';
import { Desplegable } from './Desplegable';
import { PuntoEstado } from './PuntoEstado';
import { TEXTO_TONO } from './tonos';
import { SeguimientoPago } from './SeguimientoPago';

const VISIBLES = 5;

const CLASES_ACCION_RECIBO =
  'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-secondary px-3 text-label font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-primary hover:text-primary-foreground active:scale-[.97] motion-reduce:active:scale-100 min-[420px]:flex-none';

/** Pago aún sin resultado: su seguimiento va abierto, es lo que el cliente quiere saber. */
export function PagoEnCurso({ pago }: { pago: PagoCliente }) {
  const { tono, icono } = presentacionDe('pago', pago.estado);
  return (
    <li className="grid animate-fila grid-cols-[minmax(0,1fr)] gap-4 rounded-lg bg-card p-4 shadow-sm riel:p-[18px]">
      <span className="flex items-start gap-3">
        <PuntoEstado tono={tono} icono={icono} className="size-10 [&_svg]:size-[18px]" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold">
            Póliza <span className="cifra">{pago.numeroPoliza ?? '—'}</span>
          </span>
          <span className="cifra text-label text-muted-foreground">
            {formatearFecha(pago.fechaPago)} · {ETIQUETAS_METODO_PAGO[pago.metodo]}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="cifra text-title font-bold">{formatearMoneda(pago.monto)}</span>
          <EstadoInsignia dominio="pago" estado={pago.estado} />
        </span>
      </span>
      <div className="rounded-md bg-background p-3.5">
        <SeguimientoPago pago={pago} />
      </div>
    </li>
  );
}

/** Fila del historial; al tocarla despliega el seguimiento y las acciones del recibo. */
function FilaHistorial({ pago }: { pago: PagoCliente }) {
  // El rechazado nace abierto para que el motivo se lea sin tocar.
  const [abierta, setAbierta] = useState(pago.estado === 'RECHAZADO');
  const idDetalle = useId();
  const { tono, icono, texto } = presentacionDe('pago', pago.estado);

  return (
    <li>
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls={idDetalle}
        onClick={(evento) => {
          if (!tieneSeleccionTexto(evento.currentTarget)) {
            setAbierta((valor) => !valor);
          }
        }}
        className="group fila-interactiva flex min-h-16 w-full touch-manipulation items-center gap-3 px-4 py-3 text-left select-text focus-visible:outline-offset-[-3px] active:bg-secondary"
      >
        <PuntoEstado tono={tono} icono={icono} className="size-10 [&_svg]:size-[18px]" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold transition-colors duration-150 group-hover:text-link">
            Póliza <span className="cifra">{pago.numeroPoliza ?? '—'}</span>
          </span>
          <span className="cifra truncate text-caption text-muted-foreground">
            {formatearFecha(pago.fechaPago)} · {ETIQUETAS_METODO_PAGO[pago.metodo]}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="cifra font-bold">{formatearMoneda(pago.monto)}</span>
          <span
            data-estado={pago.estado}
            data-tono={tono}
            className={cn('text-caption font-semibold', TEXTO_TONO[tono])}
          >
            {texto}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-5 shrink-0 text-muted-foreground transition-transform duration-250 ease-[var(--ease-cajon)]',
            abierta && 'rotate-180',
          )}
        />
      </button>
      <Desplegable id={idDetalle} abierto={abierta}>
        <div className="grid gap-4 px-4 pt-1 pb-4 pl-[68px] max-[400px]:pl-4">
          <p className="text-caption text-muted-foreground">
            Referencia <span className="cifra text-foreground">{pago.referencia}</span>
          </p>
          <SeguimientoPago pago={pago} />
          {pago.recibo ? (
            <div className="grid gap-2">
              <p className="text-caption text-muted-foreground">
                Recibo <span className="cifra text-foreground">{pago.recibo.codigo}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  viewTransition
                  to={`/portal/recibos/${pago.recibo.id}`}
                  aria-label={`Imprimir recibo ${pago.recibo.codigo}`}
                  className={CLASES_ACCION_RECIBO}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  Imprimir recibo
                </Link>
                <Link
                  viewTransition
                  to={`/recibos/verificar/${pago.recibo.codigo}`}
                  aria-label={`Verificar recibo ${pago.recibo.codigo}`}
                  className={CLASES_ACCION_RECIBO}
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Verificar recibo
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </Desplegable>
    </li>
  );
}

function subtotalValidado(pagos: PagoCliente[]): number {
  return pagos
    .filter((pago) => pago.estado === 'VALIDADO')
    .reduce((suma, pago) => suma + centavosDe(pago.monto), 0);
}

/** Un mes del historial: su título, lo validado en el mes y sus pagos en una tarjeta agrupada. */
function Mes({
  grupo,
  indice,
  continua = false,
}: {
  grupo: GrupoMes<PagoCliente>;
  indice: number;
  /** El mes sigue del bloque visible: no repite su título. */
  continua?: boolean;
}) {
  const idTitulo = useId();
  const validado = subtotalValidado(grupo.pagos);
  return (
    <div
      role="group"
      aria-labelledby={continua ? undefined : idTitulo}
      aria-label={continua ? grupo.titulo : undefined}
      style={{ '--i': indice } as CSSProperties}
      className="grid animate-fila grid-cols-[minmax(0,1fr)] gap-2 escalonado"
    >
      {continua ? null : (
        <div className="flex items-baseline justify-between gap-3 px-1">
          <h4 id={idTitulo} className="text-tabla font-semibold text-muted-foreground uppercase">
            {grupo.titulo}
          </h4>
          {validado > 0 ? (
            <span className="cifra text-caption text-muted-foreground">
              Validado{' '}
              <span className="font-semibold text-foreground">
                {formatearMoneda(validado / 100)}
              </span>
            </span>
          ) : null}
        </div>
      )}
      <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-lg bg-card p-0 shadow-sm">
        {grupo.pagos.map((pago) => (
          <FilaHistorial key={pago.id} pago={pago} />
        ))}
      </ul>
    </div>
  );
}

/** Historial agrupado por mes: cinco pagos y el resto tras «Ver todos los pagos (N)». */
export function HistorialPagos({ pagos }: { pagos: PagoCliente[] }) {
  const [todos, setTodos] = useState(false);
  const idResto = useId();
  const primeros = agruparPorMes(pagos.slice(0, VISIBLES));
  const resto = agruparPorMes(pagos.slice(VISIBLES));
  const ultimoMes = primeros.at(-1)?.mes;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {primeros.map((grupo, indice) => (
        <Mes key={grupo.mes} grupo={grupo} indice={indice} />
      ))}
      {resto.length > 0 ? (
        <>
          <Desplegable id={idResto} abierto={todos}>
            <div className="grid gap-4 pb-0.5">
              {resto.map((grupo, indice) => (
                <Mes
                  key={grupo.mes}
                  grupo={grupo}
                  indice={indice}
                  continua={indice === 0 && grupo.mes === ultimoMes}
                />
              ))}
            </div>
          </Desplegable>
          <Button
            type="button"
            variant="secondary"
            aria-expanded={todos}
            aria-controls={idResto}
            className="min-h-11"
            onClick={() => setTodos((valor) => !valor)}
          >
            {todos ? 'Ver menos pagos' : `Ver todos los pagos (${pagos.length})`}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'transition-transform duration-250 ease-[var(--ease-cajon)]',
                todos && 'rotate-180',
              )}
            />
          </Button>
        </>
      ) : null}
    </div>
  );
}
