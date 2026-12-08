import type { ActualizarPagoInput, CrearPagoInput, Pago } from '@oasis/shared';
import {
  actualizarPagoSchema,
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
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api-client';
import { useCuotas, usePoliza } from '@/features/polizas/hooks';
import { formatearMoneda } from '@/lib/format';

import { useActualizarPago, useCrearPago, useMetodosPagoActivos, useVistaPrevia } from '../hooks';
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

const CAMPOS_EDICION: ReadonlyArray<keyof ActualizarPagoInput> = [
  'monto',
  'fechaPago',
  'metodoPagoId',
  'referencia',
  'nota',
];

function FormularioEditarPago({ pago, alGuardar }: { pago: Pago; alGuardar: () => void }) {
  const metodos = useMetodosPagoActivos(true);
  const metodoInicial = metodos.data?.find((item) => item.codigo === pago.metodo)?.id;
  const formulario = useForm<ActualizarPagoInput>({
    resolver: zodResolver(actualizarPagoSchema),
    mode: 'onTouched',
    defaultValues: {
      monto: pago.monto,
      fechaPago: pago.fechaPago.slice(0, 10),
      metodoPagoId: metodoInicial,
      referencia: pago.referencia ?? '',
      nota: pago.nota ?? '',
    },
  });
  const actualizar = useActualizarPago();
  const errores = formulario.formState.errors;
  const { field: campoMetodo } = useController({
    control: formulario.control,
    name: 'metodoPagoId',
  });
  const monto = useWatch({ control: formulario.control, name: 'monto' }) ?? pago.monto;
  const vista = useVistaPrevia(pago.polizaId, monto);
  const polizaElegida = usePoliza(pago.polizaId);
  const saldo = polizaElegida.data?.saldo;
  const { setValue, getValues } = formulario;

  useEffect(() => {
    if (metodoInicial && !getValues('metodoPagoId')) {
      setValue('metodoPagoId', metodoInicial);
    }
  }, [metodoInicial, getValues, setValue]);

  const errorSaldo =
    vista?.tipo === 'supera-saldo'
      ? `Supera el saldo pendiente (${formatearMoneda(vista.pendiente)}).`
      : undefined;

  function manejarError(error: unknown) {
    if (error instanceof ApiError) {
      const detalle = (error.details ?? {}) as DetalleError;
      const campo = CAMPOS_EDICION.find((nombre) => nombre === detalle.campo);
      if (campo) {
        formulario.setError(campo, { message: mensajeDe(error, detalle) }, { shouldFocus: true });
        return;
      }
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible actualizar el pago');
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
        const payload: ActualizarPagoInput = {
          monto: datos.monto,
          fechaPago: datos.fechaPago,
          referencia: datos.referencia,
          nota: datos.nota?.trim() ? datos.nota.trim() : null,
          ...(datos.metodoPagoId ? { metodoPagoId: datos.metodoPagoId } : {}),
        };
        actualizar.mutate(
          { id: pago.id, datos: payload },
          { onSuccess: alGuardar, onError: manejarError },
        );
      })}
    >
      <Bloque icono={Wallet} titulo="Qué se paga">
        <div className="grid gap-1 rounded-md bg-background px-3.5 py-2.5">
          <span className="text-caption text-muted-foreground">Póliza</span>
          <span className="cifra text-label font-semibold">
            {pago.numeroPoliza ?? polizaElegida.data?.numero ?? '—'}
          </span>
        </div>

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
                ? `No puede superar ${formatearMoneda(saldo)}.`
                : 'En dólares, con punto decimal.'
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
        <Campo id="pago-metodo" label="Método" error={errores.metodoPagoId?.message}>
          {(atributos) => (
            <Select value={campoMetodo.value ?? ''} onValueChange={campoMetodo.onChange}>
              <SelectTrigger {...atributos}>
                <SelectValue placeholder={ETIQUETAS_METODO_PAGO[pago.metodo]} />
              </SelectTrigger>
              <SelectContent>
                {(metodos.data ?? []).map((metodo) => (
                  <SelectItem key={metodo.id} value={metodo.id}>
                    {metodo.nombre}
                  </SelectItem>
                ))}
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

        <Campo
          id="pago-nota"
          ayuda="Nota interna opcional (máximo 300 caracteres)."
          label="Nota interna (opcional)"
          error={errores.nota?.message}
        >
          {(atributos) => (
            <Textarea
              {...atributos}
              maxLength={300}
              rows={2}
              placeholder="Observación sobre la corrección"
              {...formulario.register('nota')}
            />
          )}
        </Campo>
      </Bloque>

      <DialogFooter>
        <Button type="submit" disabled={actualizar.isPending} data-testid="boton-guardar-pago">
          {actualizar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** HU-16 y HU-72: registra un pago o corrige uno que aún está REGISTRADO. */
/** `polizaId` preselecciona la póliza: llega del detalle de póliza o del filtro de Pagos. */
export function FormularioPago({
  alGuardar,
  polizaId: polizaInicial,
  pago,
}: {
  alGuardar: () => void;
  polizaId?: string;
  pago?: Pago;
}) {
  if (pago) {
    return <FormularioEditarPago pago={pago} alGuardar={alGuardar} />;
  }
  return <FormularioCrearPago alGuardar={alGuardar} polizaId={polizaInicial} />;
}

function FormularioCrearPago({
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
