import type { Cuota, Poliza } from '@oasis/shared';
import { fechaEnGuayaquil, sumarMontos } from '@oasis/shared';
import {
  Check,
  ChevronDown,
  CalendarRange,
  HandCoins,
  Link2,
  ListOrdered,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { AvisoError, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { CLASES_TONO, presentacionDe } from '@/components/estados';
import { LeyendaEstados } from '@/components/LeyendaEstados';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Migas } from '@/components/layout/Migas';
import { Plazo } from '@/components/Plazo';
import { iconoDeRamo } from '@/components/ramos';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { PagosRecientes } from '@/features/pagos/components/PagosRecientes';
import { formatearFecha, formatearMoneda, formatearSoloFecha } from '@/lib/format';
import { useCifraAnimada } from '@/lib/use-cifra-animada';
import { cn } from '@/lib/utils';

import { DocumentosPolizaCard } from '../components/DocumentosPolizaCard';
import { FormularioPoliza } from '../components/FormularioPoliza';
import { PlanCuotasDialog } from '../components/PlanCuotasDialog';
import { RenovarPolizaDialog } from '../components/RenovarPolizaDialog';
import { useCuotas, usePoliza } from '../hooks';
import { resumirPoliza } from '../resumen-poliza';

const POLIZAS = { a: '/polizas', texto: 'Pólizas' };
const MS_POR_DIA = 86_400_000;

/** Plazo de la vigencia en el tono de la noche: el `Plazo` de las listas usa tonos para papel. */
function plazoVigencia(fechaFin: string): string {
  const [anio, mes, dia] = fechaFin.split('-').map(Number);
  const [anioHoy, mesHoy, diaHoy] = fechaEnGuayaquil(new Date()).split('-').map(Number);
  const dias = Math.round(
    (Date.UTC(anio, mes - 1, dia) - Date.UTC(anioHoy, mesHoy - 1, diaHoy)) / MS_POR_DIA,
  );
  if (dias < 0) return `Terminó hace ${-dias} ${dias === -1 ? 'día' : 'días'}`;
  if (dias === 0) return 'Termina hoy';
  if (dias <= 30) return `Termina en ${dias} ${dias === 1 ? 'día' : 'días'}`;
  const meses = Math.round(dias / 30);
  return `Termina en ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
}

/** Monto que cuenta hasta su valor al llegar; el texto exacto queda en el nombre accesible. */
function MontoNoche({ monto, className }: { monto: string; className?: string }) {
  const animado = useCifraAnimada(Number(monto));
  return (
    <span className={cn('cifra block font-bold', className)}>
      <span className="sr-only">{formatearMoneda(monto)}</span>
      <span aria-hidden="true">{formatearMoneda(animado ?? 0)}</span>
    </span>
  );
}

function CifraNoche({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1">
      <dt className="text-caption text-sidebar-muted">{termino}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Resumen de noche (DESIGN.md §Páginas de detalle): número, estado, prima, pagado y saldo. */
function ResumenPoliza({ poliza, cuotas }: { poliza: Poliza; cuotas: Cuota[] | undefined }) {
  const resumen = cuotas ? resumirPoliza(poliza.primaTotal, cuotas) : null;

  return (
    <section
      data-superficie="noche"
      aria-label="Resumen de la póliza"
      className="relative isolate grid animate-panel gap-6 overflow-hidden rounded-xl bg-sidebar p-5 text-sidebar-foreground shadow-noche riel:p-7"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[image:var(--night-glow)]" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <p className="font-heading text-title font-bold">
            Póliza <span className="cifra">{poliza.numero}</span>
          </p>
          {poliza.polizaAnterior || poliza.renovacion ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption">
              {poliza.polizaAnterior ? (
                <Link
                  viewTransition
                  to={`/polizas/${poliza.polizaAnterior.id}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-sidebar-primary underline underline-offset-3"
                >
                  <Link2 aria-hidden="true" className="size-3.5" />
                  Renovación de <span className="cifra">{poliza.polizaAnterior.numero}</span>
                </Link>
              ) : null}
              {poliza.renovacion ? (
                <Link
                  viewTransition
                  to={`/polizas/${poliza.renovacion.id}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-sidebar-primary underline underline-offset-3"
                >
                  <Link2 aria-hidden="true" className="size-3.5" />
                  Renovada por <span className="cifra">{poliza.renovacion.numero}</span>
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EstadoInsignia dominio="poliza" estado={poliza.estado} />
          {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
        </div>
      </div>

      <div data-testid="resumen-poliza" className="grid gap-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(3,minmax(0,max-content))] sm:gap-x-12">
          <CifraNoche termino="Prima total">
            <span className="cifra block text-title font-bold riel:text-[22px]">
              {formatearMoneda(poliza.primaTotal)}
            </span>
          </CifraNoche>
          <CifraNoche termino="Pagado">
            {resumen ? (
              <MontoNoche monto={resumen.pagado} className="text-title riel:text-[22px]" />
            ) : (
              <Skeleton className="h-7 w-24 bg-sidebar-accent" />
            )}
          </CifraNoche>
          <CifraNoche termino="Saldo">
            {resumen ? (
              <MontoNoche
                monto={resumen.saldo}
                className="text-cifra text-sidebar-primary riel:text-[36px]"
              />
            ) : (
              <Skeleton className="h-9 w-28 bg-sidebar-accent" />
            )}
          </CifraNoche>
        </dl>

        <div className="grid gap-2">
          <div
            role="progressbar"
            aria-label="Pagado de la prima"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={resumen?.avance ?? 0}
            className="h-2 overflow-hidden rounded-full bg-sidebar-accent"
          >
            <span
              className="block h-full origin-left animate-crecer-x rounded-full bg-[image:var(--gold-gradient)]"
              style={{ transform: `scaleX(${(resumen?.avance ?? 0) / 100})` }}
            />
          </div>
          <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-caption text-sidebar-muted">
            <span>
              {resumen ? (
                <>
                  <span className="cifra font-semibold text-sidebar-foreground">
                    {resumen.avance} %
                  </span>{' '}
                  pagado · {resumen.cuotasPagadas} de {resumen.cuotasTotal}{' '}
                  {resumen.cuotasTotal === 1 ? 'cuota pagada' : 'cuotas pagadas'}
                </>
              ) : (
                'Calculando lo pagado…'
              )}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarRange aria-hidden="true" className="size-3.5" />
              <span className="cifra text-sidebar-foreground">
                {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
              </span>
              <span>· {plazoVigencia(poliza.fechaFin)}</span>
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Cuota en una línea: punto de estado, número y vencimiento a la izquierda; monto e insignia a la
 * derecha. Debajo, en texto de apoyo, cuándo se pagó o cuánto falta; la barra solo si es parcial.
 */
function CuotaDelPlan({
  cuota,
  indice,
  oculta,
}: {
  cuota: Cuota;
  indice: number;
  oculta: boolean;
}) {
  const titulo = `Cuota ${cuota.numero}`;
  const { tono, icono: Icono } = presentacionDe('cuota', cuota.estado);
  const avance =
    Number(cuota.valor) > 0 ? Math.min(1, Number(cuota.valorPagado) / Number(cuota.valor)) : 0;
  const parcial = avance > 0 && avance < 1;

  return (
    <li
      aria-label={titulo}
      style={{ '--i': indice } as CSSProperties}
      className={cn(
        'relative grid animate-fila grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-2 escalonado fila-interactiva',
        oculta && 'hidden',
      )}
    >
      <span
        aria-hidden="true"
        data-tono={tono}
        className={cn(
          'relative z-10 grid size-6 place-items-center rounded-full ring-4 ring-card',
          CLASES_TONO[tono],
        )}
      >
        <Icono className="size-3.5" />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="text-label">
          <span className="font-semibold">{titulo}</span>{' '}
          <span className="text-caption text-muted-foreground">
            · vence <span className="cifra">{formatearFecha(cuota.fechaVencimiento)}</span>
          </span>
        </span>
        {cuota.aplicaciones.length > 0 ? (
          <ul
            aria-label={`Pagos aplicados a la cuota ${cuota.numero}`}
            className="m-0 flex list-none flex-wrap gap-x-3 p-0 text-caption text-muted-foreground"
          >
            {cuota.aplicaciones.map((aplicacion) => (
              <li key={`${aplicacion.pagoId}-${aplicacion.fecha}`}>
                {parcial ? 'Abono' : 'Pagada'} el{' '}
                <span className="cifra">{formatearSoloFecha(aplicacion.fecha)}</span> ·{' '}
                <span className="cifra">{formatearMoneda(aplicacion.monto)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {cuota.estado !== 'PAGADA' ? <Plazo fecha={cuota.fechaVencimiento} /> : null}
        {parcial ? (
          <span
            aria-hidden="true"
            className="mt-1 block h-1 max-w-48 overflow-hidden rounded-full bg-secondary"
          >
            <span
              className="block h-full origin-left animate-crecer-x rounded-full bg-primary"
              style={{ transform: `scaleX(${avance})` }}
            />
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-3">
        <span className="text-right">
          <span className="cifra block text-label font-semibold">
            {formatearMoneda(cuota.valor)}
          </span>
          {parcial ? (
            <span className="cifra block text-caption text-muted-foreground">
              Pagado {formatearMoneda(cuota.valorPagado)}
            </span>
          ) : null}
        </span>
        <EstadoInsignia dominio="cuota" estado={cuota.estado} />
      </span>
    </li>
  );
}

function PlanDeCuotas({
  cuotas,
  alReintentar,
}: {
  cuotas: ReturnType<typeof useCuotas>;
  alReintentar: () => void;
}) {
  const [verPagadas, setVerPagadas] = useState(false);
  const lista = cuotas.data ?? [];
  const pagadas = lista.filter((cuota) => cuota.estado === 'PAGADA');
  // Con todo pagado no hay nada que esconder: la lista se ve entera.
  const plegar = pagadas.length > 0 && pagadas.length < lista.length && !verPagadas;
  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Plan de cuotas</CardTitle>
        {cuotas.data ? (
          <span className="text-caption text-muted-foreground">
            {pagadas.length} de {lista.length} pagadas
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-2">
        {cuotas.isLoading ? (
          <EsqueletoTabla />
        ) : cuotas.isError ? (
          <AvisoError error={cuotas.error} alReintentar={alReintentar} />
        ) : (
          <>
            {pagadas.length > 0 && pagadas.length < lista.length ? (
              <button
                type="button"
                aria-expanded={verPagadas}
                onClick={() => setVerPagadas((valor) => !valor)}
                className="flex min-h-control w-full items-center justify-between gap-3 rounded-md bg-background px-3 text-left text-label transition-colors duration-150 hover:bg-secondary"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="grid size-6 place-items-center rounded-full bg-estado-exito-fondo text-estado-exito">
                    <Check aria-hidden="true" className="size-3.5" />
                  </span>
                  <span>
                    <span className="font-semibold">
                      {pagadas.length} {pagadas.length === 1 ? 'cuota pagada' : 'cuotas pagadas'}
                    </span>{' '}
                    <span className="cifra text-muted-foreground">
                      · {formatearMoneda(sumarMontos(pagadas.map((cuota) => cuota.valor)))}
                    </span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-link">
                  {verPagadas ? 'Ocultar' : 'Ver'}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 transition-transform duration-200',
                      verPagadas && 'rotate-180',
                    )}
                  />
                </span>
              </button>
            ) : null}
            <ol
              aria-label="Plan de cuotas"
              className="relative m-0 grid list-none gap-0.5 p-0 before:absolute before:top-5 before:bottom-5 before:left-5 before:w-px before:-translate-x-1/2 before:bg-border"
            >
              {lista.map((cuota, indice) => (
                <CuotaDelPlan
                  key={cuota.id}
                  cuota={cuota}
                  indice={indice}
                  oculta={plegar && cuota.estado === 'PAGADA'}
                />
              ))}
            </ol>
          </>
        )}
        <LeyendaEstados dominio="cuota" />
      </CardContent>
    </Card>
  );
}

/** HU-51: el texto se muestra tal como se capturó, con sus saltos de línea. */
function TextoLargo({
  titulo,
  texto,
  vacio,
  testId,
}: {
  titulo: string;
  texto: string | null;
  vacio: string;
  testId: string;
}) {
  return (
    <div className="grid gap-1.5">
      <h3 className="text-label font-bold">{titulo}</h3>
      {texto ? (
        <p
          data-testid={testId}
          className="max-w-[75ch] rounded-md bg-background p-3 break-words whitespace-pre-line"
        >
          {texto}
        </p>
      ) : (
        <p className="text-muted-foreground">{vacio}</p>
      )}
    </div>
  );
}

function Datos({ poliza }: { poliza: Poliza }) {
  const detalles = [
    poliza.bienAsegurado
      ? { etiqueta: 'Bien o persona asegurada', valor: poliza.bienAsegurado }
      : null,
    poliza.beneficiarios ? { etiqueta: 'Beneficiarios', valor: poliza.beneficiarios } : null,
    poliza.deducible ? { etiqueta: 'Deducible', valor: poliza.deducible } : null,
  ].filter((item): item is { etiqueta: string; valor: string } => item !== null);

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Cobertura y condiciones</CardTitle>
        <span className="text-caption text-muted-foreground">
          Registrada el <span className="cifra">{formatearSoloFecha(poliza.createdAt)}</span>
          {poliza.updatedAt !== poliza.createdAt ? (
            <>
              {' '}
              · modificada el <span className="cifra">{formatearSoloFecha(poliza.updatedAt)}</span>
            </>
          ) : null}
        </span>
      </CardHeader>
      <CardContent className="grid gap-4">
        {detalles.length > 0 ? (
          <dl className="grid gap-3 rounded-md bg-background p-3 sm:grid-cols-2">
            {detalles.map(({ etiqueta, valor }) => (
              <div key={etiqueta} className="grid min-w-0 gap-0.5">
                <dt className="text-caption font-semibold text-muted-foreground">{etiqueta}</dt>
                <dd className="text-label break-words">{valor}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <TextoLargo
          titulo="Cobertura"
          texto={poliza.cobertura}
          vacio="Sin cobertura registrada."
          testId="cobertura"
        />
        <TextoLargo
          titulo="Condiciones"
          texto={poliza.condiciones}
          vacio="Sin condiciones registradas."
          testId="condiciones"
        />
      </CardContent>
    </Card>
  );
}

/** `/polizas/:id` (D17 y ADR-034): resumen de noche, cuotas, pagos, cobertura y condiciones. */
export function PolizaDetallePage() {
  const { id } = useParams<{ id: string }>();
  const navegar = useNavigate();
  const consulta = usePoliza(id);
  const poliza = consulta.data;
  const cuotas = useCuotas(poliza?.id);
  const [verCuotas, setVerCuotas] = useState(false);
  const [editando, setEditando] = useState(false);
  const [renovando, setRenovando] = useState(false);

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!poliza) {
    return (
      <div className="grid gap-4">
        <Migas anterior={POLIZAS} actual="Póliza" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  const { icono: IconoRamo } = iconoDeRamo(poliza.ramoCodigo);
  const esVigente = poliza.estado === 'VIGENTE';
  const puedeRenovar =
    (poliza.estado === 'VIGENTE' || poliza.estado === 'VENCIDA') && !poliza.renovacion;

  return (
    <div className="grid gap-5">
      {/* Desde 1024 px las migas las pinta la cabecera. */}
      <div className="lg:hidden">
        <Migas anterior={POLIZAS} actual={poliza.numero} />
      </div>

      <Encabezado
        titulo={`Póliza ${poliza.numero}`}
        icono={IconoRamo}
        meta={
          <>
            {poliza.ramo} · {poliza.clienteNombre ?? '—'} · {poliza.aseguradoraNombre ?? '—'}
          </>
        }
        descripcion={
          esVigente ? undefined : 'La póliza no está vigente: no admite pagos ni cambios.'
        }
      >
        <div>
          <BotonVolver a="/polizas" />
        </div>
        {esVigente ? (
          <Button asChild>
            <Link viewTransition to={`/pagos?nuevo=1&polizaId=${poliza.id}`}>
              <HandCoins aria-hidden="true" />
              Registrar pago
            </Link>
          </Button>
        ) : null}
        <Button type="button" variant="secondary" onClick={() => setVerCuotas(true)}>
          <ListOrdered aria-hidden="true" />
          Cuotas
        </Button>
        {esVigente ? (
          <Button type="button" variant="secondary" onClick={() => setEditando(true)}>
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        ) : null}
        {puedeRenovar ? (
          <Button
            type="button"
            variant={esVigente ? 'secondary' : 'primary'}
            onClick={() => setRenovando(true)}
            data-testid="boton-renovar-poliza"
          >
            <RefreshCw aria-hidden="true" />
            Renovar póliza
          </Button>
        ) : null}
      </Encabezado>

      <ResumenPoliza poliza={poliza} cuotas={cuotas.data} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <PlanDeCuotas cuotas={cuotas} alReintentar={() => void cuotas.refetch()} />
        <div className="grid min-w-0 gap-4">
          <PagosRecientes polizaId={poliza.id} />
          <Datos poliza={poliza} />
          <DocumentosPolizaCard polizaId={poliza.id} modo="personal" />
        </div>
      </div>

      {verCuotas ? (
        <PlanCuotasDialog
          poliza={poliza}
          abierto
          alCambiarAbierto={(abierto) => !abierto && setVerCuotas(false)}
        />
      ) : null}

      <Dialog open={editando} onOpenChange={setEditando}>
        <DialogContent
          className="max-w-[640px]"
          onEscapeKeyDown={(evento) => {
            // D16: Escape con la lista de un combobox abierta la cierra a ella, no al diálogo.
            const objetivo = evento.target;
            if (
              objetivo instanceof HTMLElement &&
              objetivo.matches('[role="combobox"][aria-expanded="true"]')
            ) {
              evento.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Editar póliza</DialogTitle>
            <DialogDescription>
              {`Póliza ${poliza.numero} de ${poliza.clienteNombre ?? 'un cliente'}. El cliente no se puede cambiar.`}
            </DialogDescription>
          </DialogHeader>
          <FormularioPoliza poliza={poliza} alGuardar={() => setEditando(false)} />
        </DialogContent>
      </Dialog>
      {renovando ? (
        <RenovarPolizaDialog
          poliza={poliza}
          abierto
          alCambiarAbierto={(abierto) => !abierto && setRenovando(false)}
          alRenovar={(nueva) => {
            setRenovando(false);
            navegar(`/polizas/${nueva.id}`, { viewTransition: true });
          }}
        />
      ) : null}
    </div>
  );
}
