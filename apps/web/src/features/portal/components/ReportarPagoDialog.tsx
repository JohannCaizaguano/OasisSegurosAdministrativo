import type { ReportarPagoClienteInput } from '@oasis/shared';
import {
  fechaEnGuayaquil,
  MAX_TAMANO_ARCHIVO_BYTES,
  reportarPagoClienteSchema,
  TIPOS_MIME_DOCUMENTO_POLIZA,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useController, useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { Campo } from '@/components/Campo';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useMetodosPagoActivos } from '@/features/pagos/hooks';
import { ApiError } from '@/lib/api-client';

import { useMisPolizasPortal, useReportarPagoPortal } from '../hooks';

interface Props {
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
  polizaIdInicial?: string;
}

const MIME_PERMITIDOS = new Set<string>(TIPOS_MIME_DOCUMENTO_POLIZA);
const ACEPTADOS = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const CAMPOS: ReadonlyArray<keyof ReportarPagoClienteInput> = [
  'polizaId',
  'monto',
  'fechaPago',
  'metodoPagoId',
  'referencia',
  'nota',
];

/** HU-17: permite al cliente reportar un pago realizado con su comprobante adjunto. */
export function ReportarPagoDialog({ abierto, alCambiarAbierto, polizaIdInicial }: Props) {
  const polizasQuery = useMisPolizasPortal(1);
  const polizasVigentes = (polizasQuery.data?.data ?? []).filter((p) => p.estado === 'VIGENTE');
  const metodosQuery = useMetodosPagoActivos(abierto);
  const metodos = metodosQuery.data ?? [];
  const reportar = useReportarPagoPortal();
  const inputRef = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  const formulario = useForm<ReportarPagoClienteInput>({
    resolver: zodResolver(reportarPagoClienteSchema),
    mode: 'onTouched',
    defaultValues: {
      polizaId: polizaIdInicial ?? '',
      monto: '',
      fechaPago: fechaEnGuayaquil(new Date()),
      metodoPagoId: '',
      referencia: '',
      nota: '',
    },
  });

  const { field: campoPoliza } = useController({ control: formulario.control, name: 'polizaId' });
  const { field: campoMetodo } = useController({
    control: formulario.control,
    name: 'metodoPagoId',
  });
  const { getValues, setValue, reset } = formulario;
  const errores = formulario.formState.errors;

  const primeraPolizaId = polizasVigentes[0]?.id;
  const primerMetodoId = metodos[0]?.id;

  useEffect(() => {
    if (!abierto) return;
    if (!getValues('polizaId')) {
      const destino = polizaIdInicial ?? primeraPolizaId;
      if (destino) setValue('polizaId', destino);
    }
  }, [abierto, polizaIdInicial, primeraPolizaId, getValues, setValue]);

  useEffect(() => {
    if (!abierto) return;
    if (!getValues('metodoPagoId') && primerMetodoId) {
      setValue('metodoPagoId', primerMetodoId);
    }
  }, [abierto, primerMetodoId, getValues, setValue]);

  function manejarArchivo(seleccionado: File | undefined) {
    setErrorArchivo(null);
    if (!seleccionado) {
      setArchivo(null);
      return;
    }
    if (!MIME_PERMITIDOS.has(seleccionado.type)) {
      setErrorArchivo('Solo se permiten archivos PDF, JPG o PNG.');
      setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (seleccionado.size === 0) {
      setErrorArchivo('El archivo está vacío.');
      setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (seleccionado.size > MAX_TAMANO_ARCHIVO_BYTES) {
      setErrorArchivo('El archivo supera el límite de 5 MB.');
      setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setArchivo(seleccionado);
  }

  function cerrar() {
    if (reportar.isPending) return;
    reset();
    setArchivo(null);
    setErrorArchivo(null);
    alCambiarAbierto(false);
  }

  function manejarError(error: unknown) {
    if (error instanceof ApiError) {
      const detalle = (error.details ?? {}) as { campo?: string };
      const campo = CAMPOS.find((nombre) => nombre === detalle.campo);
      if (campo) {
        formulario.setError(campo, { message: error.message }, { shouldFocus: true });
        return;
      }
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible reportar el pago');
  }

  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => !siguiente && cerrar()}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Reportar un pago</DialogTitle>
          <DialogDescription>
            Adjunte su comprobante (PDF, JPG o PNG hasta 5 MB). Oasis Seguros lo revisará y le
            notificará cuando su recibo verificable esté listo.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-4"
          onSubmit={formulario.handleSubmit((datos) => {
            if (!archivo) {
              setErrorArchivo('Adjunte el comprobante de pago (PDF, JPG o PNG hasta 5 MB).');
              return;
            }
            const formData = new FormData();
            formData.append('polizaId', datos.polizaId);
            formData.append('monto', datos.monto);
            formData.append('fechaPago', datos.fechaPago);
            formData.append('metodoPagoId', datos.metodoPagoId);
            formData.append('referencia', datos.referencia);
            if (datos.nota?.trim()) {
              formData.append('nota', datos.nota.trim());
            }
            formData.append('archivo', archivo);

            reportar.mutate(formData, {
              onSuccess: () => cerrar(),
              onError: manejarError,
            });
          })}
        >
          <Campo
            id="reportar-poliza"
            label="Póliza"
            ayuda="Solo puede reportar pagos sobre pólizas vigentes."
            error={errores.polizaId?.message}
          >
            {(atributos) => (
              <Select value={campoPoliza.value} onValueChange={campoPoliza.onChange}>
                <SelectTrigger {...atributos}>
                  <SelectValue placeholder="Seleccione una póliza" />
                </SelectTrigger>
                <SelectContent>
                  {polizasVigentes.map((poliza) => (
                    <SelectItem key={poliza.id} value={poliza.id}>
                      {poliza.numero} · {poliza.ramo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="reportar-monto"
              label="Monto"
              ayuda="En dólares, con punto decimal."
              error={errores.monto?.message}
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
              id="reportar-fecha"
              label="Fecha de pago"
              ayuda="No puede ser posterior a hoy."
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

          <Campo id="reportar-metodo" label="Método de pago" error={errores.metodoPagoId?.message}>
            {(atributos) => (
              <Select value={campoMetodo.value} onValueChange={campoMetodo.onChange}>
                <SelectTrigger {...atributos}>
                  <SelectValue placeholder="Seleccione el método" />
                </SelectTrigger>
                <SelectContent>
                  {metodos.map((metodo) => (
                    <SelectItem key={metodo.id} value={metodo.id}>
                      {metodo.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Campo>

          <Campo
            id="reportar-referencia"
            label="Referencia"
            ayuda="Número de comprobante, transferencia o depósito."
            error={errores.referencia?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                maxLength={100}
                placeholder="Ej.: TRF-123456"
                className="font-mono placeholder:font-sans"
                {...formulario.register('referencia')}
              />
            )}
          </Campo>

          <div className="grid gap-1.5">
            <div className="grid gap-1.5 rounded-lg bg-secondary p-3.5 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-foreground">
              <label
                htmlFor="reportar-comprobante"
                className="flex min-h-control cursor-pointer items-center gap-3"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-card text-foreground shadow-sm">
                  <Upload aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0 truncate text-label font-semibold">
                  {archivo ? archivo.name : 'Adjuntar comprobante (PDF, JPG o PNG hasta 5 MB)'}
                </span>
              </label>
              <input
                ref={inputRef}
                id="reportar-comprobante"
                type="file"
                accept={ACEPTADOS}
                disabled={reportar.isPending}
                className="sr-only"
                onChange={(evento) => manejarArchivo(evento.target.files?.[0])}
              />
            </div>
            {errorArchivo ? (
              <p role="alert" className="text-caption font-medium text-destructive">
                {errorArchivo}
              </p>
            ) : null}
          </div>

          <Campo
            id="reportar-nota"
            label="Comentario adicional (opcional)"
            ayuda="Máximo 300 caracteres."
            error={errores.nota?.message}
          >
            {(atributos) => (
              <Textarea
                {...atributos}
                rows={2}
                maxLength={300}
                placeholder="Ej.: pago correspondiente a la cuota de octubre"
                {...formulario.register('nota')}
              />
            )}
          </Campo>

          <DialogFooter>
            <Button type="button" variant="quiet" onClick={cerrar} disabled={reportar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={reportar.isPending}>
              {reportar.isPending ? 'Enviando…' : 'Reportar pago'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
