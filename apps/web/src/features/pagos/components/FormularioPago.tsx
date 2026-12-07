import type { CrearPagoInput } from '@oasis/shared';
import {
  crearPagoSchema,
  ETIQUETAS_METODO_PAGO,
  fechaEnGuayaquil,
  METODOS_PAGO,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarCheck, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { Campo } from '@/components/Campo';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiError } from '@/lib/api-client';
import { useCuotas, usePoliza } from '@/features/polizas/hooks';
import { formatearMoneda } from '@/lib/format';

import { useCrearPago, useVistaPrevia } from '../hooks';
import { ICONOS_METODO } from '../metodos';
import { montoSugerido } from '../vista-previa';
import { SelectorPoliza } from './SelectorPoliza';
import { AvisoVistaPrevia, LineaVistaPrevia } from './VistaPreviaCuotas';

/** Bloque del formulario con su icono y título: separa «qué se paga» de «cómo se pagó». */
function Bloque({
  icono: Icono,
  titulo,
  children,
}: {
  icono: LucideIcon;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="grid min-w-0 gap-4">
      <legend className="mb-3 flex items-center gap-2 text-label font-semibold">
        <span className="grid size-7 place-items-center rounded-md bg-secondary text-foreground">
          <Icono aria-hidden="true" className="size-4" />
        </span>
        {titulo}
      </legend>
      {children}
    </fieldset>
  );
}

/** Destello de hueso sobre el campo que se llenó solo: dice «esto cambió» sin moverlo. */
function destellar(id: string) {
  const campo = document.getElementById(id);
  if (!campo || typeof campo.animate !== 'function') {
    return;
  }
  campo.animate([{ backgroundColor: 'var(--secondary)' }, { backgroundColor: 'var(--card)' }], {
    duration: 900,
    easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
  });
}

const CAMPOS: ReadonlyArray<keyof CrearPagoInput> = [
  'polizaId',
  'monto',
  'fechaPago',
  'metodo',
  'referencia',
];

interface DetalleError {
  campo?: string;
  motivo?: string;
  saldo?: string;
}

/** El error del API va bajo su campo; RN-02 dice además cuánto queda por pagar. */
function mensajeDe(error: ApiError, detalle: DetalleError): string {
  return detalle.motivo === 'MONTO_SUPERA_SALDO' && detalle.saldo
    ? `Supera el saldo pendiente (${formatearMoneda(detalle.saldo)}).`
    : error.message;
}

/** HU-16: registra un pago REGISTRADO; validar y rechazar se hacen después, desde la fila. */
/** `polizaId` preselecciona la póliza: llega del detalle de póliza o del filtro de Pagos. */
export function FormularioPago({
  alGuardar,
  polizaId: polizaInicial,
}: {
  alGuardar: () => void;
  polizaId?: string;
}) {
  const formulario = useForm<CrearPagoInput>({
    resolver: zodResolver(crearPagoSchema),
    // Tras salir de un campo, el error se corrige en vivo con cada tecla.
    mode: 'onTouched',
    defaultValues: {
      polizaId: '',
      monto: '',
      fechaPago: fechaEnGuayaquil(new Date()),
      metodo: 'DEBITO_BANCARIO',
      referencia: '',
    },
  });
  const crear = useCrearPago();
  // RN-01: la póliza que llega por URL (filtro o detalle) solo se preselecciona si está vigente.
  const inicial = usePoliza(polizaInicial);
  const preseleccion = inicial.data?.estado === 'VIGENTE' ? inicial.data.id : undefined;
  const errores = formulario.formState.errors;
  const { field: campoPoliza } = useController({ control: formulario.control, name: 'polizaId' });
  const { field: campoMetodo } = useController({ control: formulario.control, name: 'metodo' });
  const monto = useWatch({ control: formulario.control, name: 'monto' });
  const vista = useVistaPrevia(campoPoliza.value, monto);
  // D24: el saldo de la póliza elegida, para verlo antes de escribir el monto.
  const polizaElegida = usePoliza(campoPoliza.value || undefined);
  const saldo = polizaElegida.data?.saldo;
  const cuotas = useCuotas(campoPoliza.value || undefined);
  const sugerido = cuotas.data ? montoSugerido(cuotas.data) : null;
  const montoEscrito = formulario.formState.dirtyFields.monto;
  const { getFieldState, getValues, setValue } = formulario;

  useEffect(() => {
    if (preseleccion) {
      setValue('polizaId', preseleccion, { shouldValidate: true });
    }
  }, [preseleccion, setValue]);

  // Al elegir la póliza, el monto propone lo pendiente de la próxima cuota si nadie lo escribió.
  useEffect(() => {
    if (!sugerido) {
      return;
    }
    if (montoEscrito || getFieldState('monto').isDirty || getValues('monto').trim() !== '') {
      return;
    }
    setValue('monto', sugerido, { shouldValidate: true });
    destellar('pago-monto');
  }, [sugerido, montoEscrito, getFieldState, getValues, setValue]);
  const numeroSugerido =
    sugerido && monto === sugerido && vista?.tipo === 'aplicacion'
      ? vista.pasos[0]?.numero
      : undefined;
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
        formulario.setError(campo, { message: mensajeDe(error, detalle) }, { shouldFocus: true });
        return;
      }
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible registrar el pago');
  }

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={formulario.handleSubmit((datos) => {
        if (errorSaldo) {
          formulario.setFocus('monto');
          return;
        }
        crear.mutate(datos, { onSuccess: alGuardar, onError: manejarError });
      })}
    >
      <Bloque icono={Wallet} titulo="Qué se paga">
        <Campo
          id="pago-poliza"
          ayuda="Solo aparecen pólizas vigentes."
          label="Póliza"
          error={errores.polizaId?.message}
        >
          {(atributos) => (
            <SelectorPoliza
              key={preseleccion ?? 'sin-poliza'}
              valorInicial={preseleccion}
              onChange={(id) => campoPoliza.onChange(id ?? '')}
              {...atributos}
            />
          )}
        </Campo>

        {saldo !== undefined ? (
          <p
            data-testid="saldo-pendiente"
            className="flex flex-wrap items-baseline gap-2 text-label"
          >
            Saldo pendiente:{' '}
            <span className="cifra text-title font-bold">{formatearMoneda(saldo)}</span>
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id="pago-monto"
            ayuda={
              saldo !== undefined
                ? numeroSugerido
                  ? `Es lo pendiente de la cuota ${numeroSugerido}. No puede superar ${formatearMoneda(saldo)}.`
                  : `No puede superar ${formatearMoneda(saldo)}.`
                : 'En dólares, con punto decimal. No puede superar el saldo pendiente de la póliza.'
            }
            label="Monto"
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
            id="pago-fecha"
            ayuda="El día en que se hizo el pago; no puede ser posterior a hoy."
            label="Fecha de pago"
            error={errores.fechaPago?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                type="date"
                max={fechaEnGuayaquil(new Date())}
                {...formulario.register('fechaPago')}
              />
            )}
          </Campo>
        </div>

        {vista?.tipo === 'aplicacion' ? (
          <div className="grid gap-3 rounded-lg bg-background p-3.5">
            <AvisoVistaPrevia vista={vista} condicional />
            <LineaVistaPrevia pasos={vista.pasos} />
          </div>
        ) : null}
      </Bloque>

      <Bloque icono={CalendarCheck} titulo="Cómo se pagó">
        <Campo id="pago-metodo" label="Método" error={errores.metodo?.message}>
          {(atributos) => (
            <Select value={campoMetodo.value} onValueChange={campoMetodo.onChange}>
              <SelectTrigger {...atributos}>
                <SelectValue placeholder="Seleccione el método" />
              </SelectTrigger>
              <SelectContent>
                {METODOS_PAGO.map((metodo) => {
                  const Icono = ICONOS_METODO[metodo];
                  return (
                    <SelectItem key={metodo} value={metodo}>
                      <span className="inline-flex items-center gap-2">
                        <Icono aria-hidden="true" className="size-4 shrink-0" />
                        {ETIQUETAS_METODO_PAGO[metodo]}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
        </Campo>

        <Campo
          id="pago-referencia"
          ayuda="Número del comprobante o del débito. No se repite en la misma póliza."
          label="Referencia"
          error={errores.referencia?.message}
        >
          {(atributos) => (
            <Input
              {...atributos}
              maxLength={100}
              placeholder="Número de comprobante o de débito"
              className="font-mono placeholder:font-sans"
              {...formulario.register('referencia')}
            />
          )}
        </Campo>
      </Bloque>

      <DialogFooter>
        <Button type="submit" disabled={crear.isPending} data-testid="boton-guardar-pago">
          {crear.isPending ? 'Registrando…' : 'Registrar pago'}
        </Button>
      </DialogFooter>
    </form>
  );
}
