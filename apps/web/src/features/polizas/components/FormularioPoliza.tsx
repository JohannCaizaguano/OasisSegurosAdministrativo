import type { ActualizarPolizaInput, CrearPolizaInput, Poliza } from '@oasis/shared';
import {
  aCentavos,
  actualizarPolizaSchema,
  crearPolizaSchema,
  montoPositivoSchema,
  proponerPlanCuotas,
  sumarMontos,
  type Cuota,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useController, useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { toast } from 'sonner';

import { Campo } from '@/components/Campo';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { CLASES_CAMPO, Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SelectorCliente } from '@/features/clientes/components/SelectorCliente';
import { ApiError } from '@/lib/api-client';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import {
  useCatalogoAseguradoras,
  useCrearPoliza,
  useCuotas,
  useEditarPoliza,
  useRamos,
} from '../hooks';
import { duracionVigencia } from '../vigencia';
import { LineaCuotas, type PasoCuota } from './LineaCuotas';

const AYUDA_PRIMA_BLOQUEADA = 'No se puede modificar: la póliza tiene pagos validados';

interface DatosFormulario {
  clienteId?: string;
  aseguradoraId: string;
  ramoId: string;
  primaTotal: string;
  fechaInicio: string;
  fechaFin: string;
  cobertura: string;
  condiciones: string;
  bienAsegurado: string;
  beneficiarios: string;
  deducible: string;
}

const MAX_TEXTO = 2000;
const MAX_BIEN_BENEFICIARIOS = 300;
const MAX_DEDUCIBLE = 150;

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

type CuotaPrevista = PasoCuota & { valor: string; fechaVencimiento: string };

/**
 * Plan que quedará al guardar (ADR-020, D13 de S4): una cuota sigue a la prima y al inicio; con N
 * cuotas se recalculan los valores con `proponerPlanCuotas` y se conservan sus fechas.
 */
function planPrevisto(
  prima: string,
  fechaInicio: string,
  fechasActuales: string[],
): CuotaPrevista[] | null {
  if (!montoPositivoSchema.safeParse(prima).success || !FECHA_ISO.test(fechaInicio)) {
    return null;
  }
  if (fechasActuales.length <= 1) {
    return [{ clave: 'c1', numero: 1, valor: sumarMontos([prima]), fechaVencimiento: fechaInicio }];
  }
  let propuesta: ReturnType<typeof proponerPlanCuotas>;
  try {
    propuesta = proponerPlanCuotas(prima, fechasActuales.length, fechaInicio);
  } catch {
    return null;
  }
  if (propuesta.length !== fechasActuales.length) {
    return null;
  }
  return propuesta.map((cuota, indice) => ({
    clave: `c${indice + 1}`,
    numero: indice + 1,
    valor: cuota.valor,
    fechaVencimiento: fechasActuales[indice],
  }));
}

/** «12 cuotas de $100,00. La primera vence el 06/10/2026.» (DESIGN.md §Diálogos de alta). */
function resumenPlan(cuotas: CuotaPrevista[]): string {
  const [primera] = cuotas;
  const ultima = cuotas[cuotas.length - 1];
  const iguales = cuotas.every((cuota) => cuota.valor === primera.valor);
  const monto = iguales
    ? `${cuotas.length} ${cuotas.length === 1 ? 'cuota' : 'cuotas'} de ${formatearMoneda(primera.valor)}`
    : `${cuotas.length} cuotas de ${formatearMoneda(primera.valor)} a ${formatearMoneda(ultima.valor)}`;
  return `${monto}. La primera vence el ${formatearFecha(primera.fechaVencimiento)}.`;
}

/** RN-15: lo que el plan guardado suma frente a la prima, con el mensaje del dominio. */
function mensajePlanDescuadrado(cuotas: readonly Cuota[], prima: string): string | null {
  const suma = sumarMontos(cuotas.map((cuota) => cuota.valor));
  return aCentavos(suma) === aCentavos(prima)
    ? null
    : `Las cuotas suman ${formatearMoneda(suma)} y la prima es ${formatearMoneda(prima)} (RN-15)`;
}

/** La prima escrita ya no es la guardada: al guardar, el API recalcula el plan. */
function cambiaLaPrima(prima: string, escrita: string): boolean {
  return !montoPositivoSchema.safeParse(escrita).success || aCentavos(escrita) !== aCentavos(prima);
}

/** «1 234 / 2 000»: el separador de miles es un espacio, como en los mensajes del esquema. */
function conMiles(valor: number): string {
  return String(valor).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** HU-51: texto largo con contador; los saltos de línea se guardan tal cual. */
function CampoTextoLargo({
  control,
  nombre,
  label,
  error,
}: {
  control: Control<DatosFormulario>;
  nombre: 'cobertura' | 'condiciones';
  label: string;
  error?: string;
}) {
  const { field } = useController({ control, name: nombre });
  const id = `poliza-${nombre}`;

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
            rows={4}
            maxLength={MAX_TEXTO}
            className={cn(CLASES_CAMPO, 'h-auto min-h-28 resize-y py-3 focus-visible:py-[11px]')}
          />
          <p className="cifra justify-self-end text-caption text-muted-foreground">
            {conMiles(field.value.length)} / {conMiles(MAX_TEXTO)}
          </p>
        </div>
      )}
    </Campo>
  );
}

interface FormularioPolizaProps {
  poliza?: Poliza;
  alGuardar: () => void;
}

/** El cliente solo existe al crear; editarlo rompería la trazabilidad (D11). */
function CampoCliente({ control, error }: { control: Control<DatosFormulario>; error?: string }) {
  const { field } = useController({ control, name: 'clienteId' });

  return (
    <Campo
      id="poliza-cliente"
      label="Cliente"
      ayuda="Solo aparecen clientes activos."
      error={error}
    >
      {(atributos) => <SelectorCliente onChange={field.onChange} {...atributos} />}
    </Campo>
  );
}

export function FormularioPoliza({ poliza, alGuardar }: FormularioPolizaProps) {
  const esEdicion = poliza !== undefined;
  const bloqueoPrima = esEdicion && poliza.tienePagosValidados;
  const resolver = esEdicion ? zodResolver(actualizarPolizaSchema) : zodResolver(crearPolizaSchema);
  const formulario = useForm<DatosFormulario>({
    resolver: resolver as Resolver<DatosFormulario>,
    defaultValues: esEdicion
      ? {
          aseguradoraId: poliza.aseguradoraId,
          ramoId: poliza.ramoId,
          primaTotal: poliza.primaTotal,
          fechaInicio: poliza.fechaInicio,
          fechaFin: poliza.fechaFin,
          cobertura: poliza.cobertura ?? '',
          condiciones: poliza.condiciones ?? '',
          bienAsegurado: poliza.bienAsegurado ?? '',
          beneficiarios: poliza.beneficiarios ?? '',
          deducible: poliza.deducible ?? '',
        }
      : {
          clienteId: '',
          aseguradoraId: '',
          ramoId: '',
          primaTotal: '',
          fechaInicio: '',
          fechaFin: '',
          cobertura: '',
          condiciones: '',
          bienAsegurado: '',
          beneficiarios: '',
          deducible: '',
        },
  });

  const crear = useCrearPoliza();
  const editar = useEditarPoliza();
  const aseguradoras = useCatalogoAseguradoras();
  const ramos = useRamos();
  const enviando = crear.isPending || editar.isPending;

  const { field: campoAseguradora } = useController({
    control: formulario.control,
    name: 'aseguradoraId',
  });
  const { field: campoRamo } = useController({ control: formulario.control, name: 'ramoId' });
  const errores = formulario.formState.errors;
  // D13: con un plan de N cuotas, cambiar la prima las recalcula al guardar; se avisa antes.
  const cuotas = useCuotas(esEdicion ? poliza.id : undefined);
  const primaEscrita = useWatch({ control: formulario.control, name: 'primaTotal' });
  const totalCuotas = cuotas.data?.length ?? 0;
  const [inicioEscrito, finEscrito] = useWatch({
    control: formulario.control,
    name: ['fechaInicio', 'fechaFin'],
  });
  const plan = planPrevisto(
    primaEscrita,
    inicioEscrito,
    (cuotas.data ?? []).map((cuota) => cuota.fechaVencimiento),
  );
  const resumen = plan ? resumenPlan(plan) : null;
  // RN-15: si el plan guardado no suma la prima, se corrige cambiando la prima o el plan; no se
  // envía una edición que lo dejaría descuadrado.
  const errorPlan =
    esEdicion &&
    !cambiaLaPrima(poliza.primaTotal, primaEscrita) &&
    cuotas.data &&
    cuotas.data.length > 0
      ? mensajePlanDescuadrado(cuotas.data, poliza.primaTotal)
      : null;
  const vigencia =
    FECHA_ISO.test(inicioEscrito) && FECHA_ISO.test(finEscrito) && finEscrito > inicioEscrito
      ? `Vigencia de ${duracionVigencia(inicioEscrito, finEscrito)}, hasta el ${formatearFecha(finEscrito)}.`
      : null;
  const avisoRecalculo =
    esEdicion && totalCuotas > 1 && Number(primaEscrita) !== Number(poliza.primaTotal)
      ? `Al guardar se recalcularán las ${totalCuotas} cuotas con la prima nueva; sus fechas se conservan.`
      : null;

  // El cliente no se monta en edición (D11): un 422 suyo ahí solo puede ir a toast.
  const camposDelFormulario: ReadonlyArray<keyof DatosFormulario> = esEdicion
    ? [
        'aseguradoraId',
        'ramoId',
        'primaTotal',
        'fechaInicio',
        'fechaFin',
        'cobertura',
        'condiciones',
        'bienAsegurado',
        'beneficiarios',
        'deducible',
      ]
    : [
        'clienteId',
        'aseguradoraId',
        'ramoId',
        'primaTotal',
        'fechaInicio',
        'fechaFin',
        'cobertura',
        'condiciones',
        'bienAsegurado',
        'beneficiarios',
        'deducible',
      ];

  function manejarError(error: unknown) {
    const detalle =
      error instanceof ApiError ? (error.details as { campo?: string } | undefined) : undefined;
    const campo = camposDelFormulario.find((nombre) => nombre === detalle?.campo);
    if (campo) {
      formulario.setError(campo, {
        message: error instanceof Error ? error.message : 'Dato inválido',
      });
      return;
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible guardar la póliza');
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={formulario.handleSubmit((datos) => {
        if (errorPlan) {
          formulario.setFocus('primaTotal');
          return;
        }
        if (esEdicion) {
          const {
            aseguradoraId,
            ramoId,
            primaTotal,
            fechaInicio,
            fechaFin,
            cobertura,
            condiciones,
            bienAsegurado,
            beneficiarios,
            deducible,
          } = datos;
          editar.mutate(
            {
              id: poliza.id,
              datos: {
                aseguradoraId,
                ramoId,
                primaTotal,
                fechaInicio,
                fechaFin,
                // El esquema convierte el texto vacío en `null`, que borra el guardado.
                cobertura,
                condiciones,
                bienAsegurado,
                beneficiarios,
                deducible,
              } as ActualizarPolizaInput,
            },
            { onSuccess: alGuardar, onError: manejarError },
          );
          return;
        }
        crear.mutate(datos as CrearPolizaInput, { onSuccess: alGuardar, onError: manejarError });
      })}
    >
      {esEdicion ? (
        <Campo
          id="poliza-numero"
          label="Número"
          ayuda="Asignado automáticamente al registrar la póliza; no se puede modificar."
        >
          {(atributos) => (
            <Input
              {...atributos}
              readOnly
              value={poliza.numero}
              className="cifra bg-secondary/60 text-muted-foreground"
            />
          )}
        </Campo>
      ) : (
        <p className="rounded-md bg-secondary px-3.5 py-2.5 text-caption text-muted-foreground">
          El número de póliza (
          <span className="cifra font-semibold text-foreground">POL-AAAA-NNNNN</span>) se asigna
          automáticamente al guardar.
        </p>
      )}

      {!esEdicion && (
        <CampoCliente control={formulario.control} error={errores.clienteId?.message} />
      )}

      <Campo
        id="poliza-aseguradora"
        label="Aseguradora"
        ayuda="Solo las aseguradoras del catálogo."
        error={errores.aseguradoraId?.message}
      >
        {(atributos) => (
          <Select value={campoAseguradora.value} onValueChange={campoAseguradora.onChange}>
            <SelectTrigger {...atributos}>
              <SelectValue placeholder="Seleccione una aseguradora" />
            </SelectTrigger>
            <SelectContent>
              {(aseguradoras.data?.data ?? []).map((aseguradora) => (
                <SelectItem key={aseguradora.id} value={aseguradora.id}>
                  {aseguradora.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Campo>

      <Campo
        id="poliza-ramo"
        label="Ramo"
        ayuda="Solo los ramos activos del catálogo."
        error={errores.ramoId?.message}
      >
        {(atributos) => (
          <Select value={campoRamo.value} onValueChange={campoRamo.onChange}>
            <SelectTrigger {...atributos}>
              <SelectValue placeholder="Seleccione un ramo" />
            </SelectTrigger>
            <SelectContent>
              {(ramos.data ?? []).map((ramo) => (
                <SelectItem key={ramo.id} value={ramo.id}>
                  {ramo.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Campo>

      <Campo
        id="poliza-prima"
        label="Prima total"
        error={errores.primaTotal?.message}
        ayuda={
          bloqueoPrima
            ? AYUDA_PRIMA_BLOQUEADA
            : 'En dólares, con punto decimal. Con varias cuotas, el plan se recalcula.'
        }
      >
        {(atributos) => (
          <Input
            {...atributos}
            inputMode="decimal"
            placeholder="0.00"
            {...formulario.register('primaTotal', { disabled: bloqueoPrima })}
          />
        )}
      </Campo>

      {avisoRecalculo && (
        <p
          role="status"
          className="rounded-md bg-estado-aviso-fondo px-3.5 py-2.5 text-label text-estado-aviso"
        >
          {avisoRecalculo}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          id="poliza-fecha-inicio"
          label="Fecha de inicio"
          ayuda="El plan de cuotas empieza a contar desde aquí."
          error={errores.fechaInicio?.message}
        >
          {(atributos) => (
            <Input {...atributos} type="date" {...formulario.register('fechaInicio')} />
          )}
        </Campo>
        <Campo
          id="poliza-fecha-fin"
          label="Fecha de fin"
          ayuda="Debe ser posterior a la fecha de inicio."
          error={errores.fechaFin?.message}
        >
          {(atributos) => <Input {...atributos} type="date" {...formulario.register('fechaFin')} />}
        </Campo>
      </div>

      {plan ? (
        <section
          aria-label="Vista previa del plan"
          className="grid animate-aviso gap-3 rounded-lg bg-background p-4"
        >
          <div className="grid gap-0.5">
            <h3 className="text-label font-semibold">
              {plan.length === 1
                ? 'Nace con una cuota por la prima'
                : `Plan de ${plan.length} cuotas`}
            </h3>
            {resumen ? <p className="cifra text-label font-semibold">{resumen}</p> : null}
            {vigencia ? <p className="text-caption text-muted-foreground">{vigencia}</p> : null}
          </div>
          <LineaCuotas etiqueta="Plan de cuotas previsto" pasos={plan} />
        </section>
      ) : null}

      <Campo
        id="poliza-bien-asegurado"
        label="Bien o persona asegurada"
        ayuda="Opcional. Hasta 300 caracteres (ej. placa, inmueble o persona cubierta)."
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
        id="poliza-beneficiarios"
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
        id="poliza-deducible"
        label="Deducible"
        ayuda="Opcional. Hasta 150 caracteres (ej. 10 % mínimo $200)."
        error={errores.deducible?.message}
      >
        {(atributos) => (
          <Input {...atributos} maxLength={MAX_DEDUCIBLE} {...formulario.register('deducible')} />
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

      {errorPlan ? (
        <p
          role="alert"
          className="rounded-md bg-estado-error-fondo px-3.5 py-3 text-label font-medium text-estado-error"
        >
          {errorPlan}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="submit" disabled={enviando || !!errorPlan} data-testid="boton-guardar-poliza">
          {enviando ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Registrar póliza'}
        </Button>
      </DialogFooter>
    </form>
  );
}
