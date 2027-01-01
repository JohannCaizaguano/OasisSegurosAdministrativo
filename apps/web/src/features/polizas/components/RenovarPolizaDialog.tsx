import type { Poliza, RenovarPolizaInput } from '@oasis/shared';
import { renovarPolizaSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useController, useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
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
import { CLASES_CAMPO, Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api-client';
import { formatearFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useRenovarPoliza } from '../hooks';
import { duracionVigencia } from '../vigencia';

const MAX_TEXTO = 2000;
const MAX_BIEN_BENEFICIARIOS = 300;
const MAX_DEDUCIBLE = 150;
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

interface DatosRenovacion {
  primaTotal: string;
  fechaInicio: string;
  fechaFin: string;
  cobertura: string;
  condiciones: string;
  bienAsegurado: string;
  beneficiarios: string;
  deducible: string;
}

function esBisiesto(anio: number): boolean {
  return (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
}

/** Día calendario siguiente a una fecha `aaaa-mm-dd` en UTC. */
function diaSiguiente(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + 1)).toISOString().slice(0, 10);
}

/** Mismo día calendario un año después (29/02 pasa a 28/02 en año no bisiesto). */
function mismoDiaUnAnioDespues(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  const anioSiguiente = anio + 1;
  const diaAjustado = mes === 2 && dia === 29 && !esBisiesto(anioSiguiente) ? 28 : dia;
  return new Date(Date.UTC(anioSiguiente, mes - 1, diaAjustado)).toISOString().slice(0, 10);
}

/** HU-68: propone nueva vigencia a continuación de la anterior (`fechaFin + 1 día`, 1 año). */
function proponerVigenciaRenovacion(fechaFinAnterior: string): {
  fechaInicio: string;
  fechaFin: string;
} {
  const fechaInicio = diaSiguiente(fechaFinAnterior);
  const fechaFin = mismoDiaUnAnioDespues(fechaInicio);
  return { fechaInicio, fechaFin };
}

function conMiles(valor: number): string {
  return String(valor).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function CampoTextoLargo({
  control,
  nombre,
  label,
  error,
}: {
  control: Control<DatosRenovacion>;
  nombre: 'cobertura' | 'condiciones';
  label: string;
  error?: string;
}) {
  const { field } = useController({ control, name: nombre });
  const id = `renovar-${nombre}`;
  return (
    <Campo
      id={id}
      label={label}
      error={error}
      ayuda="Opcional. Hasta 2 000 caracteres; los saltos de línea se conservan."
    >
      {(atributos) => (
        <div className="grid gap-1">
          <textarea
            {...atributos}
            {...field}
            rows={3}
            maxLength={MAX_TEXTO}
            className={cn(CLASES_CAMPO, 'h-auto min-h-24 resize-y py-3 focus-visible:py-[11px]')}
          />
          <p className="cifra justify-self-end text-caption text-muted-foreground">
            {conMiles(field.value.length)} / {conMiles(MAX_TEXTO)}
          </p>
        </div>
      )}
    </Campo>
  );
}

interface RenovarPolizaDialogProps {
  poliza: Poliza;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
  alRenovar: (nuevaPoliza: Poliza) => void;
}

const CAMPOS_RENOVACION: ReadonlyArray<keyof DatosRenovacion> = [
  'primaTotal',
  'fechaInicio',
  'fechaFin',
  'cobertura',
  'condiciones',
  'bienAsegurado',
  'beneficiarios',
  'deducible',
];

/**
 * HU-68: diálogo para renovar una póliza vigente o vencida con los datos precargados y la nueva
 * vigencia propuesta a continuación de la anterior.
 */
export function RenovarPolizaDialog({
  poliza,
  abierto,
  alCambiarAbierto,
  alRenovar,
}: RenovarPolizaDialogProps) {
  const propuesta = proponerVigenciaRenovacion(poliza.fechaFin);
  const formulario = useForm<DatosRenovacion>({
    resolver: zodResolver(renovarPolizaSchema) as Resolver<DatosRenovacion>,
    defaultValues: {
      primaTotal: poliza.primaTotal,
      fechaInicio: propuesta.fechaInicio,
      fechaFin: propuesta.fechaFin,
      cobertura: poliza.cobertura ?? '',
      condiciones: poliza.condiciones ?? '',
      bienAsegurado: poliza.bienAsegurado ?? '',
      beneficiarios: poliza.beneficiarios ?? '',
      deducible: poliza.deducible ?? '',
    },
  });

  const renovar = useRenovarPoliza();
  const errores = formulario.formState.errors;
  const [inicioEscrito, finEscrito] = useWatch({
    control: formulario.control,
    name: ['fechaInicio', 'fechaFin'],
  });
  const vigencia =
    FECHA_ISO.test(inicioEscrito) && FECHA_ISO.test(finEscrito) && finEscrito > inicioEscrito
      ? `Vigencia de ${duracionVigencia(inicioEscrito, finEscrito)}, hasta el ${formatearFecha(finEscrito)}.`
      : null;

  function manejarError(error: unknown) {
    const detalle =
      error instanceof ApiError ? (error.details as { campo?: string } | undefined) : undefined;
    const campo = CAMPOS_RENOVACION.find((nombre) => nombre === detalle?.campo);
    if (campo) {
      formulario.setError(campo, {
        message: error instanceof Error ? error.message : 'Dato inválido',
      });
      return;
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible renovar la póliza');
  }

  return (
    <Dialog open={abierto} onOpenChange={(valor) => !renovar.isPending && alCambiarAbierto(valor)}>
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Renovar póliza {poliza.numero}</DialogTitle>
          <DialogDescription>
            Se creará una nueva póliza vigente encadenada a {poliza.numero}. Cliente, aseguradora y
            ramo se conservan de la póliza anterior.
          </DialogDescription>
        </DialogHeader>

        <dl className="grid gap-3 rounded-lg bg-secondary p-3.5 sm:grid-cols-3">
          <div className="grid gap-0.5">
            <dt className="text-caption font-semibold text-muted-foreground">Cliente</dt>
            <dd className="text-label font-semibold">{poliza.clienteNombre ?? '—'}</dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-caption font-semibold text-muted-foreground">Aseguradora</dt>
            <dd className="text-label font-semibold">{poliza.aseguradoraNombre ?? '—'}</dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-caption font-semibold text-muted-foreground">Ramo</dt>
            <dd className="text-label font-semibold">{poliza.ramo}</dd>
          </div>
        </dl>

        <form
          className="grid gap-4"
          onSubmit={formulario.handleSubmit((datos) => {
            renovar.mutate(
              { id: poliza.id, datos: datos as RenovarPolizaInput },
              {
                onSuccess: (nueva) => {
                  alRenovar(nueva);
                },
                onError: manejarError,
              },
            );
          })}
        >
          <Campo
            id="renovar-prima"
            label="Prima total"
            ayuda="En dólares, con punto decimal."
            error={errores.primaTotal?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                inputMode="decimal"
                placeholder="0.00"
                {...formulario.register('primaTotal')}
              />
            )}
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="renovar-fecha-inicio"
              label="Fecha de inicio"
              ayuda="Propuesta al día siguiente del fin de la vigencia anterior."
              error={errores.fechaInicio?.message}
            >
              {(atributos) => (
                <Input {...atributos} type="date" {...formulario.register('fechaInicio')} />
              )}
            </Campo>
            <Campo
              id="renovar-fecha-fin"
              label="Fecha de fin"
              ayuda="Debe ser posterior a la fecha de inicio."
              error={errores.fechaFin?.message}
            >
              {(atributos) => (
                <Input {...atributos} type="date" {...formulario.register('fechaFin')} />
              )}
            </Campo>
          </div>

          {vigencia ? <p className="text-caption text-muted-foreground">{vigencia}</p> : null}

          <Campo
            id="renovar-bien-asegurado"
            label="Bien o persona asegurada"
            ayuda="Opcional. Hasta 300 caracteres."
            error={errores.bienAsegurado?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                maxLength={MAX_BIEN_BENEFICIARIOS}
                {...formulario.register('bienAsegurado')}
              />
            )}
          </Campo>

          <Campo
            id="renovar-beneficiarios"
            label="Beneficiarios"
            ayuda="Opcional. Hasta 300 caracteres."
            error={errores.beneficiarios?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                maxLength={MAX_BIEN_BENEFICIARIOS}
                {...formulario.register('beneficiarios')}
              />
            )}
          </Campo>

          <Campo
            id="renovar-deducible"
            label="Deducible"
            ayuda="Opcional. Hasta 150 caracteres."
            error={errores.deducible?.message}
          >
            {(atributos) => (
              <Input
                {...atributos}
                maxLength={MAX_DEDUCIBLE}
                {...formulario.register('deducible')}
              />
            )}
          </Campo>

          <CampoTextoLargo
            control={formulario.control}
            nombre="cobertura"
            label="Cobertura"
            error={errores.cobertura?.message}
          />
          <CampoTextoLargo
            control={formulario.control}
            nombre="condiciones"
            label="Condiciones"
            error={errores.condiciones?.message}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="quiet"
              disabled={renovar.isPending}
              onClick={() => alCambiarAbierto(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={renovar.isPending}
              data-testid="boton-confirmar-renovacion"
            >
              {renovar.isPending ? 'Renovando…' : 'Confirmar renovación'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
