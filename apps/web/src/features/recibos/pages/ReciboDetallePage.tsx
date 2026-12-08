import type { ReciboDetalle } from '@oasis/shared';
import { Ban, ChevronDown, Download, Printer, Receipt, RotateCcw, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';

import { AvisoError } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Migas } from '@/components/layout/Migas';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFecha } from '@/lib/format';

import { AnularReciboDialog } from '../components/AnularReciboDialog';
import { LineaTiempoAnclaje } from '../components/LineaTiempoAnclaje';
import { TarjetaVerificacion } from '../components/TarjetaVerificacion';
import {
  useDescargarReciboPdf,
  useQuienAnulo,
  useReenviarCorreoRecibo,
  useReintentarRecibo,
  useRecibo,
  useUltimoReintento,
} from '../hooks';

const RECIBOS = { a: '/recibos', texto: 'Recibos' };

function Dato({
  termino,
  children,
  ancho = false,
  tecnico = false,
  testId,
}: {
  termino: string;
  children: ReactNode;
  ancho?: boolean;
  tecnico?: boolean;
  testId?: string;
}) {
  return (
    <div className={ancho ? 'sm:col-span-2' : undefined}>
      <dt className="text-caption text-muted-foreground">{termino}</dt>
      <dd
        className={tecnico ? 'font-mono text-caption break-all' : 'font-semibold'}
        data-testid={testId}
      >
        {children}
      </dd>
    </div>
  );
}

/** HU-26 (D10): solo el ADMIN reintenta, solo un recibo FALLIDO y tras confirmar. */
function Reintento({ recibo }: { recibo: ReciboDetalle }) {
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');
  const ultimo = useUltimoReintento(recibo.id, esAdmin);
  const reintentar = useReintentarRecibo();

  if (!esAdmin) {
    return null;
  }

  return (
    <div className="grid gap-2">
      {recibo.estado === 'FALLIDO' ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="secondary" className="justify-self-start">
              <RotateCcw aria-hidden="true" /> Reintentar anclaje
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Reintentar el recibo {recibo.codigo}?</AlertDialogTitle>
              <AlertDialogDescription>
                El recibo vuelve a «En proceso» y se vuelve a encolar para registrarlo. El reintento
                queda en la bitácora con su nombre.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => reintentar.mutate(recibo.id)}
                disabled={reintentar.isPending}
              >
                Reintentar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
      {ultimo.data ? (
        <p className="text-caption text-muted-foreground">
          Último reintento: {ultimo.data.usuarioEmail},{' '}
          <span className="cifra">{formatearFecha(ultimo.data.creadoEn)}</span>
        </p>
      ) : null}
    </div>
  );
}

function Anulacion({ recibo }: { recibo: ReciboDetalle }) {
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');
  const quien = useQuienAnulo(recibo.id, esAdmin);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-md bg-estado-neutro-fondo text-estado-neutro"
          >
            <Ban className="size-4" />
          </span>
          Recibo anulado
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
          <Dato termino="Motivo" ancho>
            {recibo.motivoAnulacion ?? 'Sin motivo registrado'}
          </Dato>
          <Dato termino="Anulado el" testId="fecha-anulacion">
            {formatearFecha(recibo.anuladoEn)}
          </Dato>
          {quien.data ? (
            <Dato termino="Anulado por" testId="anulado-por">
              {quien.data.usuarioEmail}
            </Dato>
          ) : null}
        </dl>
      </CardContent>
    </Card>
  );
}

export function ReciboDetallePage() {
  const { id } = useParams<{ id: string }>();
  const consulta = useRecibo(id);
  const recibo = consulta.data;
  const reenviarCorreo = useReenviarCorreoRecibo();
  const descargarPdf = useDescargarReciboPdf(false);

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // `!recibo` también es cierto cuando la consulta falló.
  if (consulta.isError || !recibo) {
    return (
      <div className="grid gap-4">
        <Migas anterior={RECIBOS} actual="Recibo" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {/* Desde 1024 px las migas las pinta la cabecera. */}
      <div className="lg:hidden">
        <Migas anterior={RECIBOS} actual={recibo.codigo} />
      </div>

      <Encabezado
        titulo={`Recibo ${recibo.codigo}`}
        icono={Receipt}
        meta={
          <>
            Póliza <span className="cifra">{recibo.numeroPoliza}</span> · emitido el{' '}
            <span className="cifra">{formatearFecha(recibo.creadoEn)}</span>
          </>
        }
      >
        <div>
          <BotonVolver a="/recibos" />
        </div>
        <AnularReciboDialog recibo={recibo} />
        <Button
          type="button"
          variant="secondary"
          disabled={reenviarCorreo.isPending}
          onClick={() => reenviarCorreo.mutate(recibo.id)}
        >
          <Send aria-hidden="true" />
          {reenviarCorreo.isPending ? 'Reenviando…' : 'Reenviar correo'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={descargarPdf.isPending}
          onClick={() => descargarPdf.mutate({ id: recibo.id, codigo: recibo.codigo })}
        >
          <Download aria-hidden="true" />
          {descargarPdf.isPending ? 'Descargando…' : 'Descargar PDF'}
        </Button>
        <Button asChild variant="secondary">
          <Link viewTransition to={`/recibos/${recibo.id}/imprimir`}>
            <Printer aria-hidden="true" /> Imprimir
          </Link>
        </Button>
      </Encabezado>

      {/* Resumen de noche: el código y su estado, lo que se viene a comprobar. */}
      <header
        data-superficie="noche"
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-sidebar bg-[image:var(--night-glow)] p-5 text-sidebar-foreground shadow-noche riel:p-6"
      >
        <p className="grid min-w-0 gap-0.5">
          <span className="text-label font-semibold text-sidebar-muted">Recibo</span>{' '}
          <span className="font-mono text-headline-movil font-bold break-all riel:text-headline">
            {recibo.codigo}
          </span>
        </p>
        <EstadoInsignia dominio="recibo" estado={recibo.estado} data-testid="estado-recibo" />
      </header>

      {recibo.estado === 'ANULADO' ? <Anulacion recibo={recibo} /> : null}

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="grid min-w-0 content-start gap-4">
          <Card className="animate-panel [animation-delay:60ms]">
            <CardHeader>
              <CardTitle>Estado del anclaje</CardTitle>
              <CardDescription>
                Se actualiza solo cada 10 segundos mientras el registro está en curso.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <LineaTiempoAnclaje recibo={recibo} />
              <Reintento recibo={recibo} />
            </CardContent>
          </Card>

          <Card className="min-w-0 animate-panel [animation-delay:120ms]">
            <CardHeader>
              <CardTitle>Datos del recibo</CardTitle>
              <CardDescription>
                Red de anclaje: {recibo.chainId === 31337 ? 'Hardhat local' : 'Polygon Amoy'}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2">
                <Dato termino="Póliza">
                  <span className="cifra">{recibo.numeroPoliza}</span>
                </Dato>
                <Dato termino="Intentos de registro">
                  <span className="cifra">{recibo.intentos}</span>
                </Dato>
                <Dato termino="Emitido">{formatearFecha(recibo.creadoEn)}</Dato>
                <Dato termino="Anclado" testId="fecha-anclado">
                  {formatearFecha(recibo.ancladoEn)}
                </Dato>
              </dl>
              {/* D5: el detalle técnico es del personal y va plegado: casi nunca hace falta. */}
              <details className="group rounded-md bg-secondary px-4">
                <summary className="flex min-h-control cursor-pointer list-none items-center gap-2 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 group-open:rotate-180"
                  />
                  Datos técnicos del registro
                </summary>
                <dl className="grid gap-x-6 gap-y-3.5 pb-4 sm:grid-cols-2">
                  <Dato termino="Pago (id)" ancho tecnico>
                    {recibo.pagoId}
                  </Dato>
                  <Dato termino="idOnchain" ancho tecnico>
                    {recibo.idOnchain}
                  </Dato>
                  <Dato termino="hashRecibo (keccak256 con sal)" ancho tecnico testId="hash-recibo">
                    {recibo.hashRecibo}
                  </Dato>
                  <Dato termino="Transacción" ancho tecnico>
                    {recibo.txHash ?? 'pendiente'}
                  </Dato>
                  <Dato termino="Bloque">{recibo.blockNumber ?? '—'}</Dato>
                  <Dato termino="Gas usado">{recibo.gasUsed ?? '—'}</Dato>
                </dl>
              </details>
            </CardContent>
          </Card>
        </div>

        <TarjetaVerificacion codigo={recibo.codigo} hashRecibo={recibo.hashRecibo} />
      </div>
    </div>
  );
}
