import type { Cuota, DefinirPlanCuotasInput, Poliza, ReprogramarCuotasInput } from '@oasis/shared';
import {
  aCentavos,
  aMonto,
  definirPlanCuotasSchema,
  MAX_CUOTAS_PLAN,
  montoPositivoSchema,
  proponerPlanCuotas,
  reprogramarCuotasSchema,
  sumarMontos,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import { AvisoError, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { CLASES_TONO, presentacionDe } from '@/components/estados';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError } from '@/lib/api-client';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useCuotas, useDefinirCuotas, useReprogramarCuotas } from '../hooks';
import { LineaCuotas } from './LineaCuotas';

interface Props {
  poliza: Poliza;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/** «Cuadra», «Faltan $x» o «Sobran $x» frente a la prima (RN-15), en centavos. */
function cuadre(valores: string[], prima: string): { texto: string; cuadra: boolean } {
  if (valores.some((valor) => !montoPositivoSchema.safeParse(valor).success)) {
    return { texto: 'Revise los valores: cada cuota debe ser mayor que cero', cuadra: false };
  }
  const diferencia = aCentavos(prima) - aCentavos(sumarMontos(valores));
  if (diferencia === 0) return { texto: 'Cuadra con la prima', cuadra: true };
  const monto = formatearMoneda(aMonto(Math.abs(diferencia)));
  return { texto: diferencia > 0 ? `Faltan ${monto}` : `Sobran ${monto}`, cuadra: false };
}

function motivoSoloLectura(poliza: Poliza, cuotas: Cuota[] | undefined): string | null {
  if (poliza.estado !== 'VIGENTE') return 'La póliza no está vigente: su plan ya no cambia.';
  if (poliza.tienePagosValidados && cuotas && cuotas.every((c) => c.estado === 'PAGADA')) {
    return 'Todas las cuotas ya están pagadas.';
  }
  return null;
}

/** HU-78: reprograma cuotas pendientes/parciales conservando las pagadas en solo lectura. */
function FormularioReprogramacion({
  poliza,
  cuotasPagadas,
  cuotasPendientes,
  alCancelar,
  alGuardar,
}: {
  poliza: Poliza;
  cuotasPagadas: Cuota[];
  cuotasPendientes: Cuota[];
  alCancelar: () => void;
  alGuardar: () => void;
}) {
  const reprogramar = useReprogramarCuotas();
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const numeroInicial = cuotasPendientes[0]?.numero ?? cuotasPagadas.length + 1;

  const formulario = useForm<ReprogramarCuotasInput>({
    resolver: zodResolver(reprogramarCuotasSchema),
    defaultValues: {
      cuotas: cuotasPendientes.map((cuota) => ({
        numero: cuota.numero,
        valor: cuota.valor,
        fechaVencimiento: cuota.fechaVencimiento,
      })),
    },
  });

  const { fields, append, remove } = useFieldArray({ control: formulario.control, name: 'cuotas' });
  const filas = useWatch({ control: formulario.control, name: 'cuotas' }) ?? [];

  const minimosPorIndice = cuotasPendientes.map((c) => c.valorPagado);
  const erroresMinimo = filas.map((fila, indice) => {
    const minimo = minimosPorIndice[indice];
    if (!minimo || aCentavos(minimo) === 0) return null;
    if (!montoPositivoSchema.safeParse(fila.valor).success) return null;
    return aCentavos(fila.valor) < aCentavos(minimo)
      ? `El valor no puede ser menor a lo ya pagado (${formatearMoneda(minimo)})`
      : null;
  });
  const hayErrorMinimo = erroresMinimo.some((error) => error !== null);

  const estado = cuadre(
    [...cuotasPagadas.map((c) => c.valor), ...filas.map((fila) => fila.valor)],
    poliza.primaTotal,
  );

  const puedeAgregar = cuotasPagadas.length + fields.length < MAX_CUOTAS_PLAN;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={formulario.handleSubmit((datos) => {
        if (hayErrorMinimo) return;
        setErrorApi(null);
        reprogramar.mutate(
          {
            id: poliza.id,
            datos: {
              cuotas: datos.cuotas.map((c, indice) => ({
                numero: numeroInicial + indice,
                valor: sumarMontos([c.valor]),
                fechaVencimiento: c.fechaVencimiento,
              })),
            },
          },
          {
            onSuccess: alGuardar,
            onError: (error) =>
              setErrorApi(
                error instanceof ApiError ? error.message : 'No fue posible reprogramar las cuotas',
              ),
          },
        );
      })}
    >
      {cuotasPagadas.length > 0 ? (
        <div className="grid gap-2 rounded-lg bg-background p-3.5">
          <p className="text-caption font-semibold text-muted-foreground">
            Cuotas pagadas (solo lectura ·{' '}
            <span className="cifra">
              {formatearMoneda(sumarMontos(cuotasPagadas.map((c) => c.valor)))}
            </span>
            )
          </p>
          <ul className="m-0 grid list-none gap-1.5 p-0">
            {cuotasPagadas.map((cuota) => (
              <li
                key={cuota.id}
                className="flex flex-wrap items-center justify-between gap-2 text-label"
              >
                <span>
                  <span className="font-semibold">Cuota {cuota.numero}</span> ·{' '}
                  <span className="cifra text-muted-foreground">
                    {formatearFecha(cuota.fechaVencimiento)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="cifra font-semibold">{formatearMoneda(cuota.valor)}</span>
                  <EstadoInsignia dominio="cuota" estado="PAGADA" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-label font-semibold">Cuotas pendientes por reprogramar</p>
        {puedeAgregar ? (
          <Button
            type="button"
            variant="quiet"
            size="sm"
            onClick={() => {
              const ultimaFecha = filas[filas.length - 1]?.fechaVencimiento ?? poliza.fechaFin;
              append({
                numero: numeroInicial + fields.length,
                valor: '0.00',
                fechaVencimiento: ultimaFecha < poliza.fechaFin ? poliza.fechaFin : ultimaFecha,
              });
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            Agregar cuota
          </Button>
        ) : null}
      </div>

      <LineaCuotas
        etiqueta="Cuotas a reprogramar"
        pasos={fields.map((campo, i) => {
          const numeroCuota = numeroInicial + i;
          const minimo = minimosPorIndice[i];
          const tieneAbono = Boolean(minimo && aCentavos(minimo) > 0);
          const errorFecha = formulario.formState.errors.cuotas?.[i]?.fechaVencimiento;
          const errorValor =
            erroresMinimo[i] ?? formulario.formState.errors.cuotas?.[i]?.valor?.message;
          const puedeQuitar = !tieneAbono && fields.length > 1;
          return {
            clave: campo.id,
            numero: numeroCuota,
            contenido: (
              <div className="grid gap-1.5">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2">
                  <div className="grid gap-1">
                    <Input
                      aria-label={`Valor de la cuota ${numeroCuota}`}
                      inputMode="decimal"
                      className="cifra"
                      aria-invalid={errorValor ? true : undefined}
                      {...formulario.register(`cuotas.${i}.valor`)}
                    />
                    {tieneAbono ? (
                      <p className="cifra text-caption text-muted-foreground">
                        Pagado {formatearMoneda(minimo)} (mínimo)
                      </p>
                    ) : null}
                    {errorValor ? (
                      <p role="alert" className="text-caption font-medium text-destructive">
                        {errorValor}
                      </p>
                    ) : null}
                  </div>
                  <div className="grid gap-1">
                    <Input
                      type="date"
                      aria-label={`Vencimiento de la cuota ${numeroCuota}`}
                      min={poliza.fechaInicio}
                      max={poliza.fechaFin}
                      aria-invalid={errorFecha ? true : undefined}
                      {...formulario.register(`cuotas.${i}.fechaVencimiento`)}
                    />
                    {errorFecha ? (
                      <p role="alert" className="text-caption font-medium text-destructive">
                        {errorFecha.message}
                      </p>
                    ) : null}
                  </div>
                  {puedeQuitar ? (
                    <Button
                      type="button"
                      variant="quiet"
                      size="icon"
                      aria-label={`Quitar cuota ${numeroCuota}`}
                      onClick={() => remove(i)}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ),
          };
        })}
      />

      <p
        role="status"
        className={cn(
          'rounded-md px-3.5 py-2.5 text-label font-semibold',
          estado.cuadra
            ? 'bg-estado-exito-fondo text-estado-exito'
            : 'bg-estado-aviso-fondo text-estado-aviso',
        )}
      >
        {estado.texto}
      </p>

      {errorApi ? (
        <p role="alert" className="text-label font-medium text-destructive">
          {errorApi}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="quiet" onClick={alCancelar}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={
            fields.length === 0 || !estado.cuadra || hayErrorMinimo || reprogramar.isPending
          }
          aria-busy={reprogramar.isPending}
        >
          {reprogramar.isPending ? 'Guardando…' : 'Guardar reprogramación'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** HU-35: plan actual y, si la póliza lo admite, la propuesta mensual editable (D11, D12). */
export function PlanCuotasDialog({ poliza, abierto, alCambiarAbierto }: Props) {
  const consulta = useCuotas(abierto ? poliza.id : undefined);
  const definir = useDefinirCuotas();
  const [modo, setModo] = useState<'ver' | 'editar' | 'reprogramar'>('ver');
  const [numero, setNumero] = useState('3');
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const soloLectura = motivoSoloLectura(poliza, consulta.data);
  const cuotasPagadas = (consulta.data ?? []).filter((cuota) => cuota.estado === 'PAGADA');
  const cuotasPendientes = (consulta.data ?? []).filter((cuota) => cuota.estado !== 'PAGADA');
  const puedeReprogramar =
    poliza.estado === 'VIGENTE' && poliza.tienePagosValidados && cuotasPendientes.length > 0;

  const formulario = useForm<DefinirPlanCuotasInput>({
    resolver: zodResolver(definirPlanCuotasSchema),
    defaultValues: { cuotas: [] },
  });
  const { fields, replace } = useFieldArray({ control: formulario.control, name: 'cuotas' });
  const filas = useWatch({ control: formulario.control, name: 'cuotas' }) ?? [];
  const estado = cuadre(
    filas.map((fila) => fila.valor),
    poliza.primaTotal,
  );
  const pagado = sumarMontos((consulta.data ?? []).map((cuota) => cuota.valorPagado));
  const avance = Math.min(aCentavos(pagado) / Math.max(aCentavos(poliza.primaTotal), 1), 1);
  const n = Number(numero);
  const numeroValido = Number.isInteger(n) && n >= 1 && n <= MAX_CUOTAS_PLAN;

  function proponer() {
    setErrorApi(null);
    replace(proponerPlanCuotas(poliza.primaTotal, n, poliza.fechaInicio));
  }

  return (
    <Dialog open={abierto} onOpenChange={alCambiarAbierto}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Plan de cuotas · {poliza.numero}</DialogTitle>
          <DialogDescription>
            Prima {formatearMoneda(poliza.primaTotal)} · vigencia{' '}
            {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
          </DialogDescription>
        </DialogHeader>

        {modo === 'ver' &&
          (consulta.isLoading ? (
            <EsqueletoTabla />
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : (
            <div className="grid gap-4">
              <div className="grid gap-2 rounded-lg bg-background p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="cifra text-label font-semibold">
                    Pagado {formatearMoneda(pagado)} de {formatearMoneda(poliza.primaTotal)}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {(consulta.data ?? []).length === 1
                      ? '1 cuota'
                      : `${(consulta.data ?? []).length} cuotas`}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="block h-1.5 overflow-hidden rounded-full bg-secondary"
                >
                  <span
                    className="block h-full origin-left animate-crecer-x rounded-full bg-foreground"
                    style={{ width: `${Math.round(avance * 100)}%` }}
                  />
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N.º</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Vencimiento</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(consulta.data ?? []).map((cuota, posicion) => (
                    <TableRow
                      key={cuota.id}
                      style={{ '--i': posicion } as CSSProperties}
                      className="animate-fila escalonado"
                    >
                      <TableCell>
                        <span
                          className={cn(
                            'cifra grid size-6 place-items-center rounded-full text-mini font-bold',
                            CLASES_TONO[presentacionDe('cuota', cuota.estado).tono],
                          )}
                        >
                          {cuota.numero}
                        </span>
                      </TableCell>
                      <TableCell className="cifra text-right font-semibold">
                        {formatearMoneda(cuota.valor)}
                      </TableCell>
                      <TableCell className="cifra">
                        {formatearFecha(cuota.fechaVencimiento)}
                      </TableCell>
                      <TableCell>
                        <EstadoInsignia dominio="cuota" estado={cuota.estado} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ))}

        {modo === 'ver' && soloLectura && (
          <p className="rounded-md bg-secondary px-3.5 py-3 text-label text-muted-foreground">
            {soloLectura}
          </p>
        )}

        {modo === 'ver' && !soloLectura && !consulta.isLoading && !consulta.isError && (
          <DialogFooter>
            {puedeReprogramar ? (
              <Button type="button" variant="secondary" onClick={() => setModo('reprogramar')}>
                Reprogramar cuotas pendientes
              </Button>
            ) : (
              <Button type="button" variant="secondary" onClick={() => setModo('editar')}>
                Cambiar plan
              </Button>
            )}
          </DialogFooter>
        )}

        {modo === 'reprogramar' && (
          <FormularioReprogramacion
            poliza={poliza}
            cuotasPagadas={cuotasPagadas}
            cuotasPendientes={cuotasPendientes}
            alCancelar={() => setModo('ver')}
            alGuardar={() => setModo('ver')}
          />
        )}

        {modo === 'editar' && (
          <form
            noValidate
            className="grid gap-4"
            onSubmit={formulario.handleSubmit((datos) => {
              setErrorApi(null);
              definir.mutate(
                {
                  id: poliza.id,
                  datos: {
                    cuotas: datos.cuotas.map((c) => ({ ...c, valor: sumarMontos([c.valor]) })),
                  },
                },
                {
                  onSuccess: () => {
                    setModo('ver');
                    replace([]);
                  },
                  onError: (error) =>
                    setErrorApi(
                      error instanceof ApiError ? error.message : 'No fue posible guardar el plan',
                    ),
                },
              );
            })}
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="grid w-40 gap-1.5">
                <Label htmlFor="plan-numero">Número de cuotas</Label>
                <Input
                  id="plan-numero"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_CUOTAS_PLAN}
                  value={numero}
                  onChange={(evento) => setNumero(evento.target.value)}
                />
              </div>
              <Button type="button" variant="quiet" disabled={!numeroValido} onClick={proponer}>
                Proponer
              </Button>
            </div>

            {fields.length > 0 && (
              <>
                <LineaCuotas
                  etiqueta="Cuotas propuestas"
                  pasos={fields.map((campo, i) => {
                    const errorFecha = formulario.formState.errors.cuotas?.[i]?.fechaVencimiento;
                    return {
                      clave: campo.id,
                      numero: i + 1,
                      contenido: (
                        <div className="grid grid-cols-2 items-start gap-2">
                          <Input
                            aria-label={`Valor de la cuota ${i + 1}`}
                            inputMode="decimal"
                            className="cifra"
                            {...formulario.register(`cuotas.${i}.valor`)}
                          />
                          <div className="grid gap-1">
                            <Input
                              type="date"
                              aria-label={`Vencimiento de la cuota ${i + 1}`}
                              min={poliza.fechaInicio}
                              max={poliza.fechaFin}
                              aria-invalid={errorFecha ? true : undefined}
                              {...formulario.register(`cuotas.${i}.fechaVencimiento`)}
                            />
                            {errorFecha && (
                              <p role="alert" className="text-caption font-medium text-destructive">
                                {errorFecha.message}
                              </p>
                            )}
                          </div>
                        </div>
                      ),
                    };
                  })}
                />
                <p
                  role="status"
                  className={cn(
                    'rounded-md px-3.5 py-2.5 text-label font-semibold',
                    estado.cuadra
                      ? 'bg-estado-exito-fondo text-estado-exito'
                      : 'bg-estado-aviso-fondo text-estado-aviso',
                  )}
                >
                  {estado.texto}
                </p>
              </>
            )}

            {errorApi && (
              <p role="alert" className="text-label font-medium text-destructive">
                {errorApi}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="quiet" onClick={() => setModo('ver')}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={fields.length === 0 || !estado.cuadra || definir.isPending}
                aria-busy={definir.isPending}
              >
                {definir.isPending ? 'Guardando…' : 'Guardar plan'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
