import {
  aCentavos,
  aMonto,
  ETIQUETAS_METODO_PAGO,
  sumarMontos,
  type Cuota,
  type Pago,
  type PagoDetalle,
  type Poliza,
} from '@oasis/shared';
import {
  Building2,
  CalendarDays,
  Check,
  Hash,
  Mail,
  Phone,
  Circle,
  Clock,
  FileText,
  History,
  ListChecks,
  Receipt,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { LineaTiempo, type PasoLineaTiempo } from '@/components/LineaTiempo';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useCliente } from '@/features/clientes/hooks';
import { avatarCliente, nombreCliente } from '@/features/clientes/nombre-cliente';
import { useCuotas, usePoliza } from '@/features/polizas/hooks';
import { formatearFecha, formatearFechaHoraEcuador, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { esperaDesde } from '../espera';
import { usePago, useVistaPrevia } from '../hooks';
import { ICONOS_METODO } from '../metodos';
import { LineaVistaPrevia } from './VistaPreviaCuotas';

export type DecisionPago = 'validar' | 'rechazar';

function Seccion({
  id,
  icono: Icono,
  titulo,
  children,
}: {
  id: string;
  icono: LucideIcon;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid animate-fila gap-3">
      <h3 id={id} className="flex items-center gap-2.5 text-title font-bold">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-foreground">
          <Icono aria-hidden="true" className="size-4" />
        </span>
        {titulo}
      </h3>
      {children}
    </section>
  );
}

function Dato({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{termino}</dt>
      <dd className="min-w-0 text-right font-semibold break-words">{children}</dd>
    </>
  );
}

/**
 * El documento del pago (DESIGN.md §Mesa de validación): una hoja con un giro de -0,6° sobre
 * arena hundida, para distinguir lo que notificó el cliente o la aseguradora de la interfaz.
 */
export function HojaPago({
  pago,
  cliente,
  enlazarPoliza = false,
}: {
  pago: Pago;
  cliente?: string;
  /** El número de póliza enlaza a su página (en el detalle; no a mitad de una validación). */
  enlazarPoliza?: boolean;
}) {
  const Icono = ICONOS_METODO[pago.metodo];
  return (
    <div className="rounded-lg bg-secondary p-3 sm:p-4">
      <div className="grid -rotate-[0.6deg] gap-3 rounded-md bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3 border-b border-dashed border-input pb-3">
          <div className="grid min-w-0 gap-0.5">
            <span className="text-caption text-muted-foreground">Referencia</span>
            <span className="font-mono text-label font-semibold break-all tabular-nums">
              {pago.referencia ?? 'Sin referencia'}
            </span>
          </div>
          <span className="cifra shrink-0 text-title font-bold">{formatearMoneda(pago.monto)}</span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-label">
          <Dato termino="Fecha de pago">
            <span className="cifra">{formatearFecha(pago.fechaPago)}</span>
          </Dato>
          <Dato termino="Método">
            <span className="inline-flex items-center gap-1.5">
              <Icono aria-hidden="true" className="size-4 shrink-0" />
              {ETIQUETAS_METODO_PAGO[pago.metodo]}
            </span>
          </Dato>
          <Dato termino="Póliza">
            {enlazarPoliza ? (
              <Link
                viewTransition
                to={`/polizas/${pago.polizaId}`}
                className="cifra text-link underline underline-offset-3 hover:decoration-2"
              >
                {pago.numeroPoliza ?? '—'}
              </Link>
            ) : (
              <span className="cifra">{pago.numeroPoliza ?? '—'}</span>
            )}
          </Dato>
          {cliente ? <Dato termino="Cliente">{cliente}</Dato> : null}
        </dl>
      </div>
    </div>
  );
}

function pasosDe(pago: PagoDetalle): PasoLineaTiempo[] {
  const registrado: PasoLineaTiempo = {
    titulo: 'Registrado',
    estado: 'Completado',
    tono: 'exito',
    icono: Check,
    fecha: formatearFecha(pago.createdAt),
  };
  if (pago.estado === 'VALIDADO') {
    return [
      registrado,
      { titulo: 'Revisado', estado: 'Completado', tono: 'exito', icono: Check },
      {
        titulo: 'Validado · recibo emitido',
        estado: 'Completado',
        tono: 'exito',
        icono: Check,
        fecha: formatearFecha(pago.validadoEn),
      },
    ];
  }
  if (pago.estado === 'RECHAZADO') {
    return [
      registrado,
      { titulo: 'Revisado', estado: 'Completado', tono: 'exito', icono: Check },
      {
        titulo: 'Rechazado',
        estado: 'Sin recibo',
        tono: 'error',
        icono: X,
        fecha: formatearFecha(pago.rechazadoEn),
      },
    ];
  }
  return [
    registrado,
    { titulo: 'En revisión', estado: 'En curso', tono: 'proceso', icono: Clock },
    { titulo: 'Validación y recibo', estado: 'Pendiente', tono: 'neutro', icono: Circle },
  ];
}

function textoEspera(dias: number): string {
  return dias === 0 ? 'Desde hoy' : dias === 1 ? '1 día' : `${dias} días`;
}

/** Un dato del resumen: etiqueta arriba y valor debajo, en una casilla de arena. */
function Ficha({
  termino,
  icono: Icono,
  children,
  ancha = false,
}: {
  termino: string;
  icono?: LucideIcon;
  children: ReactNode;
  ancha?: boolean;
}) {
  return (
    <div
      className={cn(
        'grid min-w-0 gap-0.5 rounded-md bg-background px-3.5 py-2.5',
        ancha && 'col-span-2',
      )}
    >
      <dt className="text-caption text-muted-foreground">{termino}</dt>
      <dd className="flex min-w-0 items-center gap-1.5 text-label font-semibold break-words">
        {Icono ? (
          <Icono aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        ) : null}
        <span className="min-w-0">{children}</span>
      </dd>
    </div>
  );
}

/** Tarjeta de una de las partes del pago (cliente o póliza), con su enlace al pie. */
function Parte({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="grid min-w-0 animate-fila content-start gap-3 rounded-lg border border-border p-4"
    >
      <h3
        id={id}
        className="text-tabla font-semibold tracking-[0.06em] text-muted-foreground uppercase"
      >
        {titulo}
      </h3>
      {children}
    </section>
  );
}

function ParteCliente({ clienteId }: { clienteId: string }) {
  const consulta = useCliente(clienteId);
  const cliente = consulta.data;
  if (!cliente) {
    return (
      <Parte id="titulo-cliente-pago" titulo="Cliente">
        {consulta.isError ? (
          <p className="text-caption text-muted-foreground">No se pudo cargar el cliente.</p>
        ) : (
          <Skeleton className="h-16 w-full" />
        )}
      </Parte>
    );
  }
  const nombre = nombreCliente(cliente);
  const avatar = avatarCliente(cliente);
  return (
    <Parte id="titulo-cliente-pago" titulo="Cliente">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-10 shrink-0 place-items-center bg-secondary text-label font-semibold',
            avatar.forma === 'cuadrado' ? 'rounded-sm' : 'rounded-full',
          )}
        >
          {avatar.texto}
        </span>
        <div className="grid min-w-0">
          <Link
            viewTransition
            to={`/clientes/${cliente.id}`}
            className="truncate text-label font-semibold text-link underline underline-offset-3 hover:decoration-2"
          >
            {nombre}
          </Link>
          <span className="cifra text-caption text-muted-foreground">{cliente.identificacion}</span>
        </div>
      </div>
      <ul className="m-0 grid list-none gap-1.5 p-0 text-caption">
        <li className="flex min-w-0 items-center gap-2">
          <Mail aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate" title={cliente.email}>
            {cliente.email}
          </span>
        </li>
        <li className="flex items-center gap-2">
          <Phone aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="cifra">{cliente.telefono ?? 'Sin teléfono'}</span>
        </li>
      </ul>
    </Parte>
  );
}

function PartePoliza({ poliza, cuotas }: { poliza: Poliza; cuotas?: Cuota[] }) {
  const pagado = cuotas ? sumarMontos(cuotas.map((cuota) => cuota.valorPagado)) : undefined;
  const saldo =
    pagado === undefined ? undefined : aMonto(aCentavos(poliza.primaTotal) - aCentavos(pagado));
  const proporcion =
    pagado === undefined || aCentavos(poliza.primaTotal) === 0
      ? 0
      : Math.min(aCentavos(pagado) / aCentavos(poliza.primaTotal), 1);
  return (
    <Parte id="titulo-poliza-pago" titulo="Póliza">
      <div className="grid min-w-0 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            viewTransition
            to={`/polizas/${poliza.id}`}
            className="cifra text-label font-semibold text-link underline underline-offset-3 hover:decoration-2"
          >
            {poliza.numero}
          </Link>
          <EstadoInsignia dominio="poliza" estado={poliza.estado} />
          {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
        </div>
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-caption text-muted-foreground">
          <RamoEtiqueta codigo={poliza.ramoCodigo} nombre={poliza.ramo} className="gap-1" />
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Building2 aria-hidden="true" className="size-3.5" />
            {poliza.aseguradoraNombre ?? '—'}
          </span>
        </span>
        <span className="cifra text-caption text-muted-foreground">
          Vigencia {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
        </span>
      </div>
      <dl className="grid grid-cols-3 gap-2 border-t border-border pt-3">
        <div className="grid gap-0.5">
          <dt className="text-caption text-muted-foreground">Prima</dt>
          <dd className="cifra text-label font-semibold">{formatearMoneda(poliza.primaTotal)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-caption text-muted-foreground">Pagado</dt>
          <dd className="cifra text-label font-semibold">
            {pagado === undefined ? '—' : formatearMoneda(pagado)}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-caption text-muted-foreground">Saldo</dt>
          <dd className="cifra text-label font-bold">
            {saldo === undefined ? '—' : formatearMoneda(saldo)}
          </dd>
        </div>
      </dl>
      <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-secondary">
        <span
          className="block h-full origin-left animate-crecer-x rounded-full bg-foreground"
          style={{ width: `${proporcion * 100}%` }}
        />
      </span>
    </Parte>
  );
}

/** Las cuotas del pago: las aplicadas si se validó; las que cubriría si espera validación. */
function CuotasDelPago({ pago, cuotas }: { pago: PagoDetalle; cuotas?: Cuota[] }) {
  const vista = useVistaPrevia(
    pago.estado === 'REGISTRADO' ? pago.polizaId : undefined,
    pago.monto,
  );
  if (pago.aplicaciones.length > 0) {
    const vencimientos = new Map(cuotas?.map((cuota) => [cuota.numero, cuota.fechaVencimiento]));
    return (
      <ul aria-label="Aplicación a cuotas" className="grid gap-1.5">
        {pago.aplicaciones.map((aplicacion) => {
          const vence = vencimientos.get(aplicacion.cuotaNumero);
          return (
            <li
              key={aplicacion.cuotaNumero}
              className="flex items-center justify-between gap-3 rounded-md bg-background px-3.5 py-2.5"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-estado-exito-fondo text-estado-exito">
                  <Check aria-hidden="true" className="size-3.5" />
                </span>
                <span className="font-semibold">Cuota {aplicacion.cuotaNumero}</span>
                {vence ? (
                  <span className="text-caption text-muted-foreground">
                    · vence <span className="cifra">{formatearFecha(vence)}</span>
                  </span>
                ) : null}
              </span>
              <span className="cifra font-semibold">{formatearMoneda(aplicacion.monto)}</span>
            </li>
          );
        })}
      </ul>
    );
  }
  if (pago.estado === 'VALIDADO') {
    return <p className="text-muted-foreground">Este pago no tiene cuotas aplicadas.</p>;
  }
  if (pago.estado === 'RECHAZADO') {
    return (
      <p className="text-muted-foreground">El pago se rechazó y no se aplicó a ninguna cuota.</p>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="text-muted-foreground">Se aplicará a las cuotas pendientes cuando se valide.</p>
      {vista?.tipo === 'aplicacion' ? <LineaVistaPrevia pasos={vista.pasos} /> : null}
      {vista?.tipo === 'supera-saldo' ? (
        <p className="rounded-md bg-estado-error-fondo px-3.5 py-3 text-estado-error">
          El monto supera lo pendiente de la póliza ({formatearMoneda(vista.pendiente)}).
        </p>
      ) : null}
    </div>
  );
}

function Contenido({ pago, poliza }: { pago: PagoDetalle; poliza?: Poliza }) {
  const cuotas = useCuotas(pago.polizaId);
  const IconoMetodo = ICONOS_METODO[pago.metodo];
  return (
    <div className="grid gap-7">
      <Seccion id="titulo-documento-pago" icono={FileText} titulo="Datos del pago">
        <dl className="grid grid-cols-2 gap-2">
          <Ficha termino="Fecha de pago" icono={CalendarDays}>
            <span className="cifra">{formatearFecha(pago.fechaPago)}</span>
          </Ficha>
          <Ficha termino="Método" icono={IconoMetodo}>
            {ETIQUETAS_METODO_PAGO[pago.metodo]}
          </Ficha>
          <Ficha termino="Referencia" icono={Hash} ancha>
            <span className="font-mono break-all">{pago.referencia ?? 'Sin referencia'}</span>
          </Ficha>
          <Ficha termino="Registrado" icono={Clock}>
            <span className="cifra">{formatearFechaHoraEcuador(pago.createdAt)}</span>
          </Ficha>
          {pago.validadoEn ? (
            <Ficha termino="Validado" icono={Check}>
              <span className="cifra">{formatearFechaHoraEcuador(pago.validadoEn)}</span>
            </Ficha>
          ) : pago.rechazadoEn ? (
            <Ficha termino="Rechazado" icono={X}>
              <span className="cifra">{formatearFechaHoraEcuador(pago.rechazadoEn)}</span>
            </Ficha>
          ) : (
            <Ficha termino="En espera" icono={History}>
              {textoEspera(esperaDesde(pago.createdAt, new Date()).dias)}
            </Ficha>
          )}
        </dl>
        {pago.motivoRechazo ? (
          <p className="rounded-md bg-estado-error-fondo px-3.5 py-3 break-words text-estado-error">
            <span className="font-semibold">Motivo del rechazo: </span>
            {pago.motivoRechazo}
          </p>
        ) : null}
        {pago.nota ? (
          <p className="text-caption break-words text-muted-foreground">
            <span className="font-semibold text-foreground">Nota de auditoría: </span>
            {pago.nota}
          </p>
        ) : null}
      </Seccion>

      {poliza && pago.estado === 'REGISTRADO' && poliza.estado !== 'VIGENTE' ? (
        <p
          role="note"
          className="flex items-start gap-2.5 rounded-md bg-estado-error-fondo px-3.5 py-3 text-estado-error"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            La póliza ya no está vigente: este pago no se puede validar. Revise con el cliente o
            rechácelo con su motivo.
          </span>
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {poliza ? (
          <>
            <ParteCliente clienteId={poliza.clienteId} />
            <PartePoliza poliza={poliza} cuotas={cuotas.data} />
          </>
        ) : (
          <>
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </>
        )}
      </div>

      <Seccion id="titulo-aplicaciones" icono={ListChecks} titulo="Cuotas que cubre">
        <CuotasDelPago pago={pago} cuotas={cuotas.data} />
      </Seccion>

      <Seccion id="titulo-seguimiento-pago" icono={History} titulo="Seguimiento">
        <div className="[&_li]:animate-fila [&_li:nth-child(2)]:[animation-delay:80ms] [&_li:nth-child(3)]:[animation-delay:160ms]">
          <LineaTiempo etiqueta="Seguimiento del pago" pasos={pasosDe(pago)} />
        </div>
      </Seccion>

      {pago.recibo ? (
        <Seccion id="titulo-recibo-pago" icono={Receipt} titulo="Recibo">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              viewTransition
              to={`/recibos/${pago.recibo.id}`}
              className="cifra inline-flex min-h-control items-center font-semibold text-link underline underline-offset-3 hover:decoration-2"
            >
              {pago.recibo.codigo}
            </Link>
            <EstadoInsignia dominio="recibo" estado={pago.recibo.estado} />
          </div>
        </Seccion>
      ) : null}
    </div>
  );
}

/** Cabecera de noche: el monto en oro y el estado, lo primero que se mira (DESIGN.md §Ventana modal). */
function Cabecera({ pago, cliente }: { pago?: PagoDetalle; cliente?: string }) {
  return (
    <div
      data-superficie="noche"
      className="grid gap-3 bg-sidebar bg-[image:var(--night-glow)] px-5 pt-5 pb-6 text-sidebar-foreground"
    >
      <div className="grid gap-0.5 pr-12">
        <DialogTitle className="text-label font-semibold text-sidebar-muted">
          Detalle del pago
        </DialogTitle>
        <DialogDescription className="text-label text-sidebar-muted">
          {pago ? (
            <>
              Póliza{' '}
              <span className="cifra text-sidebar-foreground">{pago.numeroPoliza ?? '—'}</span>
              {cliente ? <> · {cliente}</> : null}
            </>
          ) : (
            'Datos del pago, las cuotas que cubrió y su recibo.'
          )}
        </DialogDescription>
      </div>
      {pago ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <span className="cifra animate-fila text-heroe leading-none font-bold text-sidebar-primary">
            {formatearMoneda(pago.monto)}
          </span>
          <EstadoInsignia dominio="pago" estado={pago.estado} />
        </div>
      ) : (
        <Skeleton className="h-9 w-40 opacity-20" />
      )}
    </div>
  );
}

/** HU-20 y HU-36 (D14): datos del pago, su seguimiento, a qué cuotas se aplicó y su recibo. */
export function DetallePagoSheet({
  pagoId,
  alCerrar,
  alDecidir,
  enCurso = false,
}: {
  pagoId: string | null;
  alCerrar: () => void;
  /** Validar o rechazar desde el pie; la página abre el diálogo de siempre. */
  alDecidir?: (pago: PagoDetalle, decision: DecisionPago) => void;
  enCurso?: boolean;
}) {
  const consulta = usePago(pagoId ?? undefined);
  const pago = consulta.data;
  const poliza = usePoliza(pago?.polizaId);
  const cliente = poliza.data?.clienteNombre;

  return (
    <Dialog open={pagoId !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent
        // DESIGN.md §Ventana modal: el foco entra a la X, no a la primera acción del pie.
        onOpenAutoFocus={(evento) => {
          const cerrar = evento.currentTarget;
          if (cerrar instanceof HTMLElement) {
            evento.preventDefault();
            cerrar.querySelector<HTMLElement>(':scope > button:last-child')?.focus();
          }
        }}
        // La X del primitivo queda sobre la cabecera de noche: toma los tonos y el foco de la noche.
        className="flex max-w-[720px] flex-col gap-0 overflow-hidden p-0 sm:p-0 [&>button:last-child]:text-sidebar-muted [&>button:last-child]:hover:bg-sidebar-accent [&>button:last-child]:hover:text-sidebar-foreground [&>button:last-child]:focus-visible:outline-sidebar-primary"
      >
        <Cabecera pago={pago} cliente={cliente} />
        {/* Región desplazable alcanzable por teclado (WCAG 2.1.1): el foco dibuja el contorno
            por dentro para que el borde del panel no lo recorte. */}
        <div
          role="region"
          aria-label="Contenido del pago"
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto px-5 py-6 focus-visible:outline-offset-[-3px]"
        >
          {consulta.isLoading ? (
            <div className="grid gap-4" aria-hidden="true">
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : pago ? (
            <Contenido pago={pago} poliza={poliza.data} />
          ) : (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border bg-card px-5 py-4 *:flex-1">
          <DialogClose asChild>
            <Button type="button" variant="quiet">
              Cerrar
            </Button>
          </DialogClose>
          {pago?.estado === 'REGISTRADO' && alDecidir ? (
            <>
              <Button
                type="button"
                variant="danger-outline"
                disabled={enCurso}
                onClick={() => alDecidir(pago, 'rechazar')}
              >
                <X aria-hidden="true" />
                Rechazar
              </Button>
              <Button type="button" disabled={enCurso} onClick={() => alDecidir(pago, 'validar')}>
                <Check aria-hidden="true" />
                Validar
              </Button>
            </>
          ) : null}
          {pago?.recibo ? (
            <Button asChild variant="secondary">
              <Link viewTransition to={`/recibos/${pago.recibo.id}`}>
                <Receipt aria-hidden="true" />
                Ver recibo
              </Link>
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
