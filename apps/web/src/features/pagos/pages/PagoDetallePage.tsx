import {
  aCentavos,
  aMonto,
  ETIQUETAS_METODO_PAGO,
  sumarMontos,
  type Cuota,
  type PagoDetalle,
  type Poliza,
} from '@oasis/shared';
import {
  Building2,
  CalendarDays,
  Check,
  Circle,
  Clock,
  Download,
  FileText,
  Hash,
  History,
  ListChecks,
  Mail,
  Pencil,
  Phone,
  Receipt,
  Send,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { AvisoError } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { LineaTiempo, type PasoLineaTiempo } from '@/components/LineaTiempo';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Migas } from '@/components/layout/Migas';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useCliente } from '@/features/clientes/hooks';
import { avatarCliente, nombreCliente } from '@/features/clientes/nombre-cliente';
import { useCuotas, usePoliza } from '@/features/polizas/hooks';
import { useReenviarCorreoRecibo } from '@/features/recibos/hooks';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFecha, formatearFechaHoraEcuador, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { esperaDesde } from '../espera';
import {
  useDescargarComprobantePago,
  usePago,
  useRechazarPago,
  useValidarPago,
  useVistaPrevia,
} from '../hooks';
import { ICONOS_METODO } from '../metodos';
import { FormularioPago } from '../components/FormularioPago';
import { RechazarPagoDialog } from '../components/RechazarPagoDialog';
import { ValidarPagoDialog } from '../components/ValidarPagoDialog';
import { LineaVistaPrevia } from '../components/VistaPreviaCuotas';

type DecisionPago = 'validar' | 'rechazar';

const PAGOS = { a: '/pagos', texto: 'Pagos' };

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
      <h2 id={id} className="flex items-center gap-2.5 text-title font-bold">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-foreground">
          <Icono aria-hidden="true" className="size-4" />
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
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

/** Resumen de noche: el monto en oro y el estado, lo primero que se mira. */
function Resumen({ pago }: { pago: PagoDetalle }) {
  const IconoMetodo = ICONOS_METODO[pago.metodo];
  return (
    <section
      data-superficie="noche"
      aria-label="Resumen del pago"
      className="grid animate-panel gap-3 rounded-xl bg-sidebar bg-[image:var(--night-glow)] p-5 text-sidebar-foreground shadow-noche"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-0.5">
          <span className="text-label text-sidebar-muted">Monto del pago</span>
          <span className="cifra text-heroe leading-none font-bold text-sidebar-primary">
            {formatearMoneda(pago.monto)}
          </span>
        </div>
        <EstadoInsignia dominio="pago" estado={pago.estado} />
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-sidebar-muted">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" className="size-4" />
          <span className="cifra text-sidebar-foreground">{formatearFecha(pago.fechaPago)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <IconoMetodo aria-hidden="true" className="size-4" />
          {ETIQUETAS_METODO_PAGO[pago.metodo]}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Hash aria-hidden="true" className="size-4" />
          <span className="font-mono text-sidebar-foreground">{pago.referencia ?? '—'}</span>
        </span>
      </p>
    </section>
  );
}

/** HU-20 y HU-36 (D14 y ADR-034): el pago como página, con sus cuotas, su seguimiento y su recibo. */
export function PagoDetallePage() {
  const { id } = useParams<{ id: string }>();
  const consulta = usePago(id);
  const pago = consulta.data;
  const poliza = usePoliza(pago?.polizaId);
  const cuotas = useCuotas(pago?.polizaId);
  const cliente = poliza.data?.clienteNombre;
  const validar = useValidarPago();
  const rechazar = useRechazarPago();
  const descargarComprobante = useDescargarComprobantePago();
  const reenviarCorreo = useReenviarCorreoRecibo();
  const [decision, setDecision] = useState<DecisionPago | null>(null);
  const [editando, setEditando] = useState(false);

  const rol = useAuthStore((estado) => estado.usuario?.rol);
  const esPersonal = rol === 'ADMIN' || rol === 'OPERADOR';
  const enCurso = validar.isPending || rechazar.isPending;
  const puedeDecidir = esPersonal && pago?.estado === 'REGISTRADO';

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!pago) {
    return (
      <div className="grid gap-4">
        <Migas anterior={PAGOS} actual="Pago" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {/* Desde 1024 px las migas las pinta la cabecera. */}
      <div className="lg:hidden">
        <Migas anterior={PAGOS} actual={pago.referencia ?? 'Pago'} />
      </div>

      <Encabezado
        titulo={`Pago ${pago.referencia ?? formatearFecha(pago.fechaPago)}`}
        icono={FileText}
        meta={
          <>
            Póliza <span className="cifra">{pago.numeroPoliza ?? '—'}</span>
            {cliente ? <> · {cliente}</> : null}
          </>
        }
      >
        <div>
          <BotonVolver a="/pagos" />
        </div>
        {puedeDecidir ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={enCurso}
              onClick={() => setEditando(true)}
            >
              <Pencil aria-hidden="true" />
              Editar
            </Button>
            <Button
              type="button"
              variant="danger-outline"
              disabled={enCurso}
              onClick={() => setDecision('rechazar')}
            >
              <X aria-hidden="true" />
              Rechazar
            </Button>
            <Button type="button" disabled={enCurso} onClick={() => setDecision('validar')}>
              <Check aria-hidden="true" />
              Validar
            </Button>
          </>
        ) : null}
      </Encabezado>

      <Resumen pago={pago} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-6">
          <Seccion id="titulo-documento-pago" icono={FileText} titulo="Datos del pago">
            <Card>
              <CardContent className="pt-5">
                <dl className="grid grid-cols-2 gap-2">
                  <Ficha termino="Fecha de pago" icono={CalendarDays}>
                    <span className="cifra">{formatearFecha(pago.fechaPago)}</span>
                  </Ficha>
                  <Ficha termino="Método" icono={ICONOS_METODO[pago.metodo]}>
                    {ETIQUETAS_METODO_PAGO[pago.metodo]}
                  </Ficha>
                  <Ficha termino="Referencia" icono={Hash} ancha>
                    <span className="font-mono break-all">
                      {pago.referencia ?? 'Sin referencia'}
                    </span>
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
                  <p className="mt-3 rounded-md bg-estado-error-fondo px-3.5 py-3 break-words text-estado-error">
                    <span className="font-semibold">Motivo del rechazo: </span>
                    {pago.motivoRechazo}
                  </p>
                ) : null}
                {pago.nota ? (
                  <p className="mt-3 text-caption break-words text-muted-foreground">
                    <span className="font-semibold text-foreground">Nota de auditoría: </span>
                    {pago.nota}
                  </p>
                ) : null}
                {pago.tieneComprobante ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-secondary px-3.5 py-2.5">
                    <span className="truncate text-label font-semibold">
                      {pago.comprobanteNombre ?? 'Comprobante adjunto'}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={descargarComprobante.isPending}
                      onClick={() => descargarComprobante.mutate(pago.id)}
                    >
                      <Download aria-hidden="true" className="size-4" />
                      {descargarComprobante.isPending ? 'Descargando…' : 'Ver comprobante'}
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </Seccion>

          {poliza.data && pago.estado === 'REGISTRADO' && poliza.data.estado !== 'VIGENTE' ? (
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
            {poliza.data ? (
              <>
                <ParteCliente clienteId={poliza.data.clienteId} />
                <PartePoliza poliza={poliza.data} cuotas={cuotas.data} />
              </>
            ) : (
              <>
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-40 w-full" />
              </>
            )}
          </div>
        </div>

        <div className="grid min-w-0 content-start gap-6">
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
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
                  <Link
                    viewTransition
                    to={`/recibos/${pago.recibo.id}`}
                    className="cifra inline-flex min-h-control items-center font-semibold text-link underline underline-offset-3 hover:decoration-2"
                  >
                    {pago.recibo.codigo}
                  </Link>
                  <EstadoInsignia dominio="recibo" estado={pago.recibo.estado} />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={reenviarCorreo.isPending}
                      onClick={() => {
                        if (pago.recibo) {
                          reenviarCorreo.mutate(pago.recibo.id);
                        }
                      }}
                    >
                      <Send aria-hidden="true" className="size-4" />
                      {reenviarCorreo.isPending ? 'Reenviando…' : 'Reenviar correo'}
                    </Button>
                    <Button asChild variant="secondary" size="sm">
                      <Link viewTransition to={`/recibos/${pago.recibo.id}`}>
                        <Receipt aria-hidden="true" />
                        Ver recibo
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </Seccion>
          ) : null}
        </div>
      </div>

      <Dialog open={editando} onOpenChange={setEditando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar pago</DialogTitle>
            <DialogDescription>
              Solo los pagos por validar pueden corregirse. Los cambios no modifican la póliza.
            </DialogDescription>
          </DialogHeader>
          {editando ? <FormularioPago pago={pago} alGuardar={() => setEditando(false)} /> : null}
        </DialogContent>
      </Dialog>

      {decision === 'validar' ? (
        <ValidarPagoDialog
          pago={pago}
          abierto
          enCurso={enCurso}
          alCambiarAbierto={(abierto) => !abierto && setDecision(null)}
          alConfirmar={({ nota }) =>
            validar.mutate(
              { id: pago.id, entrada: { confirmado: true, nota } },
              { onSettled: () => setDecision(null) },
            )
          }
        />
      ) : null}
      {decision === 'rechazar' ? (
        <RechazarPagoDialog
          pago={pago}
          abierto
          enCurso={enCurso}
          alCambiarAbierto={(abierto) => !abierto && setDecision(null)}
          alConfirmar={({ motivo }) =>
            rechazar.mutate(
              { id: pago.id, entrada: { confirmado: true, motivo } },
              { onSettled: () => setDecision(null) },
            )
          }
        />
      ) : null}
    </div>
  );
}
