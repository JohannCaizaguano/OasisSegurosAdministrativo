import type { CrearPagoInput } from '@oasis/shared';
import { crearPagoSchema, fechaEnGuayaquil } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { Campo } from '@/components/Campo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectorPoliza } from '@/features/pagos/components/SelectorPoliza';
import { useCrearPago, useVistaPrevia } from '@/features/pagos/hooks';
import { montoSugerido, proximaCuota } from '@/features/pagos/vista-previa';
import { useCuotas } from '@/features/polizas/hooks';
import { ApiError } from '@/lib/api-client';
import { formatearFecha, formatearMoneda } from '@/lib/format';

const CAMPOS: ReadonlyArray<keyof CrearPagoInput> = [
  'polizaId',
  'monto',
  'fechaPago',
  'metodo',
  'referencia',
];

const VALORES_INICIALES: CrearPagoInput = {
  polizaId: '',
  monto: '',
  // El registro rápido no pregunta el método: es el débito que notifica la aseguradora.
  metodo: 'DEBITO_BANCARIO',
  referencia: '',
  fechaPago: fechaEnGuayaquil(new Date()),
};

interface DetalleError {
  campo?: string;
  motivo?: string;
  saldo?: string;
}

/**
 * Registro rápido de Inicio (DESIGN.md §Registro rápido y ADR-034): póliza, cuota, monto y
 * referencia; el formulario completo con comprobante sigue en Pagos. Valida RN-01 y RN-02 con el
 * error junto a su campo y deja al personal en Inicio.
 */
export function RegistroRapido() {
  const formulario = useForm<CrearPagoInput>({
    resolver: zodResolver(crearPagoSchema),
    mode: 'onTouched',
    defaultValues: VALORES_INICIALES,
  });
  const crear = useCrearPago({ silencioso: true });
  const { field: campoPoliza } = useController({ control: formulario.control, name: 'polizaId' });
  const monto = useWatch({ control: formulario.control, name: 'monto' });
  const cuotas = useCuotas(campoPoliza.value || undefined);
  const proxima = cuotas.data ? proximaCuota(cuotas.data) : null;
  const sugerido = cuotas.data ? montoSugerido(cuotas.data) : null;
  const vista = useVistaPrevia(campoPoliza.value, monto);
  const montoEscrito = formulario.formState.dirtyFields.monto;
  const errores = formulario.formState.errors;
  const { setValue } = formulario;

  // Al elegir la póliza, el monto propone lo pendiente de la próxima cuota si nadie lo escribió.
  useEffect(() => {
    if (sugerido && !montoEscrito) {
      setValue('monto', sugerido, { shouldValidate: true });
    }
  }, [sugerido, montoEscrito, setValue]);

  // RN-02 antes de enviar (D24): el API lo vuelve a exigir al registrar y al validar.
  const errorSaldo =
    vista?.tipo === 'supera-saldo'
      ? `Supera el saldo pendiente (${formatearMoneda(vista.pendiente)}).`
      : undefined;

  function manejarError(error: unknown) {
    if (error instanceof ApiError) {
      const detalle = (error.details ?? {}) as DetalleError;
      const campo = CAMPOS.find((nombre) => nombre === detalle.campo);
      if (campo) {
        formulario.setError(
          campo,
          {
            message:
              detalle.motivo === 'MONTO_SUPERA_SALDO' && detalle.saldo
                ? `Supera el saldo pendiente (${formatearMoneda(detalle.saldo)}).`
                : error.message,
          },
          { shouldFocus: true },
        );
        return;
      }
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible registrar el pago');
  }

  return (
    <Card className="min-w-0 animate-panel">
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Registro rápido</CardTitle>
        <Link
          viewTransition
          to="/pagos?nuevo=1"
          className="inline-flex min-h-control items-center gap-1.5 text-label font-semibold text-link underline underline-offset-3"
        >
          Formulario completo con comprobante
        </Link>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-4 riel:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto] riel:items-start"
          onSubmit={formulario.handleSubmit((datos) => {
            if (errorSaldo) {
              formulario.setFocus('monto');
              return;
            }
            crear.mutate(datos, {
              onSuccess: () => {
                toast.success('Pago registrado. Queda por validar.');
                formulario.reset({ ...VALORES_INICIALES, polizaId: datos.polizaId });
              },
              onError: manejarError,
            });
          })}
        >
          <Campo
            id="rapido-poliza"
            label="Póliza"
            ayuda="Solo aparecen pólizas vigentes."
            error={errores.polizaId?.message}
          >
            {(atributos) => (
              <SelectorPoliza
                {...atributos}
                onChange={(id) => {
                  campoPoliza.onChange(id ?? '');
                  setValue('monto', '', { shouldValidate: false });
                }}
              />
            )}
          </Campo>

          <div className="grid content-start gap-2">
            <span className="text-label font-semibold">Cuota</span>
            <output className="cifra flex min-h-input items-center rounded-md bg-secondary px-3.5 text-label">
              {proxima
                ? `Cuota ${proxima.numero} · ${formatearFecha(proxima.fechaVencimiento)}`
                : '—'}
            </output>
          </div>

          <Campo
            id="rapido-monto"
            label="Monto"
            ayuda="Se llena con lo pendiente de la próxima cuota."
            error={errores.monto?.message ?? errorSaldo}
          >
            {(atributos) => (
              <Input
                {...atributos}
                inputMode="decimal"
                placeholder="0.00"
                className="cifra"
                {...formulario.register('monto')}
              />
            )}
          </Campo>

          <Campo
            id="rapido-referencia"
            label="Referencia"
            ayuda="No se repite en la misma póliza."
            error={errores.referencia?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                maxLength={100}
                placeholder="Comprobante o débito"
                {...formulario.register('referencia')}
              />
            )}
          </Campo>

          <div className="flex riel:pt-0.5">
            <Button type="submit" disabled={crear.isPending} className="max-riel:w-full">
              {crear.isPending ? 'Registrando…' : 'Registrar pago'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
