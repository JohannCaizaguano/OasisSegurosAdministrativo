import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type Resolver } from 'react-hook-form';
import { useId } from 'react';
import { CircleCheck, CircleX, Download, LoaderCircle, type LucideIcon } from 'lucide-react';
import type { Pago } from '@oasis/shared';
import { aCentavos, aMonto, validarPagoSchema } from '@oasis/shared';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePoliza } from '@/features/polizas/hooks';
import { formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useDescargarComprobantePago, useVistaPrevia } from '../hooks';
import { HojaPago } from './HojaPago';
import { AvisoVistaPrevia } from './VistaPreviaCuotas';

type Resultado = 'ok' | 'falla' | 'espera';

const ICONOS_RESULTADO: Record<Resultado, { icono: LucideIcon; clase: string }> = {
  ok: { icono: CircleCheck, clase: 'text-estado-exito' },
  falla: { icono: CircleX, clase: 'text-estado-error' },
  espera: { icono: LoaderCircle, clase: 'text-muted-foreground motion-safe:animate-spin' },
};

/** Comprobación automática de la mesa: icono y texto, nunca solo el color. */
function Comprobacion({ resultado, children }: { resultado: Resultado; children: string }) {
  const { icono: Icono, clase } = ICONOS_RESULTADO[resultado];
  return (
    <li data-resultado={resultado} className="flex animate-fila items-start gap-2 text-label">
      <Icono aria-hidden="true" className={cn('mt-px size-[18px] shrink-0', clase)} />
      <span className={resultado === 'falla' ? 'font-semibold text-estado-error' : undefined}>
        {children}
      </span>
    </li>
  );
}

interface Props {
  pago: Pago;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
  alConfirmar: (datos: { nota?: string }) => void;
  enCurso: boolean;
}

type Formulario = { confirmado?: boolean; nota?: string };

/**
 * HU-18 (D10): la segunda de las tres acciones es marcar la casilla tras revisar el resumen;
 * la tercera, «Validar y emitir recibo». El montaje por pago reinicia el formulario.
 */
export function ValidarPagoDialog({
  pago,
  abierto,
  alCambiarAbierto,
  alConfirmar,
  enCurso,
}: Props) {
  const baseId = useId();
  // RHF tipa la casilla como `boolean` y el esquema exige el literal `true`.
  const { register, handleSubmit, formState } = useForm<Formulario>({
    resolver: zodResolver(validarPagoSchema) as Resolver<Formulario>,
    defaultValues: { confirmado: false, nota: '' },
  });
  const vista = useVistaPrevia(pago.polizaId, pago.monto);
  const descargarComprobante = useDescargarComprobantePago();
  const superaSaldo = vista?.tipo === 'supera-saldo';
  const poliza = usePoliza(pago.polizaId);
  const estadoPoliza = poliza.data?.estado;
  // D24: lo que quedará por pagar si el pago se valida.
  const saldo = poliza.data?.saldo;
  const saldoTrasValidar =
    saldo === undefined ? null : aMonto(Math.max(0, aCentavos(saldo) - aCentavos(pago.monto)));
  const errorConfirmado = formState.errors.confirmado?.message;
  const errorNota = formState.errors.nota?.message;
  const idConfirmado = `${baseId}-confirmado`;
  const idNota = `${baseId}-nota`;

  return (
    <Dialog open={abierto} onOpenChange={alCambiarAbierto}>
      <DialogContent className="max-w-[880px] gap-5">
        <DialogHeader>
          <DialogTitle>Validar pago</DialogTitle>
          <DialogDescription>
            Se emitirá el recibo y se registrará para que cualquiera pueda verificarlo. El cliente
            lo verá en su portal. La acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>

        {/* Mesa de validación (DESIGN.md): el documento a la izquierda y la decisión a la derecha. */}
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-6">
          <div className="grid content-start gap-4">
            <HojaPago pago={pago} />
            {pago.tieneComprobante ? (
              <Button
                type="button"
                variant="secondary"
                disabled={descargarComprobante.isPending}
                onClick={() => descargarComprobante.mutate(pago.id)}
              >
                <Download aria-hidden="true" className="size-4" />
                {descargarComprobante.isPending ? 'Descargando comprobante…' : 'Ver comprobante'}
              </Button>
            ) : null}
            <section aria-labelledby={`${baseId}-comprobaciones`} className="grid gap-2">
              <h3 id={`${baseId}-comprobaciones`} className="text-label font-semibold">
                Comprobaciones
              </h3>
              <ul className="grid gap-2 [&>li:nth-child(2)]:[animation-delay:60ms] [&>li:nth-child(3)]:[animation-delay:120ms]">
                <Comprobacion
                  resultado={
                    estadoPoliza === undefined
                      ? 'espera'
                      : estadoPoliza === 'VIGENTE'
                        ? 'ok'
                        : 'falla'
                  }
                >
                  {estadoPoliza === undefined
                    ? 'Comprobando la póliza…'
                    : estadoPoliza === 'VIGENTE'
                      ? 'La póliza está vigente'
                      : 'La póliza ya no está vigente'}
                </Comprobacion>
                <Comprobacion resultado={vista === null ? 'espera' : superaSaldo ? 'falla' : 'ok'}>
                  {vista === null
                    ? 'Calculando el saldo pendiente…'
                    : superaSaldo
                      ? 'El monto no cabe en el saldo de la póliza'
                      : 'El monto cabe en el saldo de la póliza'}
                </Comprobacion>
                <Comprobacion resultado={pago.referencia ? 'ok' : 'falla'}>
                  {pago.referencia ? 'Tiene referencia del pago' : 'Falta la referencia del pago'}
                </Comprobacion>
              </ul>
            </section>
          </div>

          <div className="grid content-start gap-4">
            <div
              data-superficie="noche"
              className="grid gap-1 rounded-lg bg-sidebar bg-[image:var(--night-glow)] p-4 text-sidebar-foreground shadow-noche"
            >
              <span className="text-label text-sidebar-muted">Monto a validar</span>
              <span className="cifra text-heroe leading-none font-bold text-sidebar-primary">
                {formatearMoneda(pago.monto)}
              </span>
              {poliza.data?.clienteNombre ? (
                <span className="text-label text-sidebar-muted">{poliza.data.clienteNombre}</span>
              ) : null}
              {saldoTrasValidar !== null ? (
                <span data-testid="saldo-tras-validar" className="text-label text-sidebar-muted">
                  Saldo tras validar:{' '}
                  <span className="cifra font-semibold text-sidebar-foreground">
                    {formatearMoneda(saldoTrasValidar)}
                  </span>
                </span>
              ) : null}
            </div>
            <AvisoVistaPrevia vista={vista} />

            <form
              noValidate
              className="grid gap-4"
              onSubmit={handleSubmit((valores) =>
                alConfirmar({ nota: valores.nota?.trim() || undefined }),
              )}
            >
              <div className="grid gap-1.5">
                <div className="flex min-h-control items-center gap-3 rounded-md bg-secondary px-3.5 py-2.5 transition-colors has-[:checked]:bg-estado-exito-fondo">
                  <input
                    {...register('confirmado', { setValueAs: (valor) => valor === true })}
                    id={idConfirmado}
                    type="checkbox"
                    className="size-5 shrink-0 accent-foreground"
                    aria-invalid={errorConfirmado ? true : undefined}
                    aria-describedby={errorConfirmado ? `${idConfirmado}-error` : undefined}
                  />
                  <Label htmlFor={idConfirmado} className="cursor-pointer leading-snug">
                    Confirmo que revisé la póliza y los datos del pago
                  </Label>
                </div>
                {errorConfirmado ? (
                  <p
                    id={`${idConfirmado}-error`}
                    role="alert"
                    className="text-caption font-medium text-destructive"
                  >
                    {errorConfirmado}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={idNota}>Nota de auditoría (opcional)</Label>
                <Input
                  {...register('nota')}
                  id={idNota}
                  placeholder="Ej.: débito confirmado por la aseguradora"
                  aria-invalid={errorNota ? true : undefined}
                  aria-describedby={errorNota ? `${idNota}-error` : undefined}
                />
                {errorNota ? (
                  <p
                    id={`${idNota}-error`}
                    role="alert"
                    className="text-caption font-medium text-destructive"
                  >
                    {errorNota}
                  </p>
                ) : null}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => alCambiarAbierto(false)}
                  disabled={enCurso}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={enCurso || superaSaldo}
                  aria-busy={enCurso}
                  data-testid="confirmar-validar"
                >
                  {enCurso ? 'Validando…' : 'Validar y emitir recibo'}
                </Button>
              </DialogFooter>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
