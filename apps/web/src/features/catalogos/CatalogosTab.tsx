import {
  actualizarMetodoPagoSchema,
  actualizarRamoSchema,
  crearMetodoPagoSchema,
  crearRamoSchema,
  type CrearMetodoPagoInput,
  type CrearRamoInput,
  type MetodoPagoDetalle,
  type RamoDetalle,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ban, CircleCheck, Pencil, Plus, Power, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { toast } from 'sonner';

import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { CLASES_TONO } from '@/components/estados';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import {
  useActualizarMetodoPago,
  useActualizarRamo,
  useCrearMetodoPago,
  useCrearRamo,
  useDesactivarMetodoPago,
  useDesactivarRamo,
  useMetodosPagoAdmin,
  useRamosAdmin,
  useReactivarMetodoPago,
  useReactivarRamo,
} from './hooks';

type ElementoCatalogo = RamoDetalle | MetodoPagoDetalle;
type TipoCatalogo = 'ramo' | 'metodo';

interface TextosCatalogo {
  titulo: string;
  singular: string;
  botonNuevo: string;
  vacio: string;
  consecuenciaDesactivar: string;
}

const TEXTOS: Record<TipoCatalogo, TextosCatalogo> = {
  ramo: {
    titulo: 'Ramos',
    singular: 'ramo',
    botonNuevo: 'Nuevo ramo',
    vacio: 'Sin ramos registrados todavía.',
    consecuenciaDesactivar:
      'Las pólizas existentes conservan este ramo, pero no aparecerá al registrar pólizas nuevas.',
  },
  metodo: {
    titulo: 'Métodos de pago',
    singular: 'método de pago',
    botonNuevo: 'Nuevo método de pago',
    vacio: 'Sin métodos de pago registrados todavía.',
    consecuenciaDesactivar:
      'Los pagos ya registrados conservan este método, pero no aparecerá al registrar pagos nuevos.',
  },
};

function InsigniaEstadoCatalogo({ activo }: { activo: boolean }) {
  const Icono = activo ? CircleCheck : Ban;
  return (
    <span
      data-estado={activo ? 'ACTIVO' : 'DESACTIVADO'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-2 text-caption font-semibold',
        activo ? CLASES_TONO.exito : CLASES_TONO.neutro,
      )}
    >
      <Icono aria-hidden="true" className="size-3.5 shrink-0" />
      {activo ? 'Activo' : 'Desactivado'}
    </span>
  );
}

interface DatosFormularioCatalogo {
  codigo?: string;
  nombre: string;
}

function FormularioCatalogo({
  tipo,
  elemento,
  alGuardar,
  onCrear,
  onActualizar,
  enviando,
}: {
  tipo: TipoCatalogo;
  elemento: ElementoCatalogo | null;
  alGuardar: () => void;
  onCrear: (
    datos: CrearRamoInput | CrearMetodoPagoInput,
    callbacks: { onSuccess: () => void; onError: (error: unknown) => void },
  ) => void;
  onActualizar: (
    payload: { id: string; datos: { nombre: string } },
    callbacks: { onSuccess: () => void; onError: (error: unknown) => void },
  ) => void;
  enviando: boolean;
}) {
  const esEdicion = elemento !== null;
  const esquema = esEdicion
    ? tipo === 'ramo'
      ? actualizarRamoSchema
      : actualizarMetodoPagoSchema
    : tipo === 'ramo'
      ? crearRamoSchema
      : crearMetodoPagoSchema;

  const formulario = useForm<DatosFormularioCatalogo>({
    resolver: zodResolver(esquema) as unknown as Resolver<DatosFormularioCatalogo>,
    defaultValues: esEdicion ? { nombre: elemento.nombre } : { codigo: '', nombre: '' },
  });

  const errores = formulario.formState.errors;

  function manejarError(error: unknown) {
    const detalle =
      error instanceof ApiError ? (error.details as { campo?: string } | undefined) : undefined;
    if (detalle?.campo === 'codigo' || detalle?.campo === 'nombre') {
      formulario.setError(detalle.campo, {
        message: error instanceof Error ? error.message : 'Dato inválido',
      });
      return;
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible guardar el catálogo');
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={formulario.handleSubmit((datos) => {
        if (esEdicion) {
          onActualizar(
            { id: elemento.id, datos: { nombre: datos.nombre } },
            { onSuccess: alGuardar, onError: manejarError },
          );
          return;
        }
        onCrear(
          { codigo: datos.codigo ?? '', nombre: datos.nombre },
          { onSuccess: alGuardar, onError: manejarError },
        );
      })}
    >
      <Campo
        id={`catalogo-${tipo}-codigo`}
        label="Código"
        ayuda={
          esEdicion
            ? 'El código no se puede modificar después de crearse.'
            : 'Mayúsculas, números y guiones bajos (2 a 40 caracteres).'
        }
        error={errores.codigo?.message}
      >
        {(atributos) =>
          esEdicion ? (
            <Input
              {...atributos}
              readOnly
              value={elemento.codigo}
              className="cifra bg-secondary/60 text-muted-foreground"
            />
          ) : (
            <Input
              {...atributos}
              maxLength={40}
              className="cifra uppercase"
              {...formulario.register('codigo')}
            />
          )
        }
      </Campo>

      <Campo
        id={`catalogo-${tipo}-nombre`}
        label="Nombre"
        ayuda="Nombre visible en formularios y listados (2 a 120 caracteres)."
        error={errores.nombre?.message}
      >
        {(atributos) => <Input {...atributos} maxLength={120} {...formulario.register('nombre')} />}
      </Campo>

      <DialogFooter>
        <Button type="submit" disabled={enviando} aria-busy={enviando}>
          {enviando ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Guardar'}
        </Button>
      </DialogFooter>
    </form>
  );
}

function SeccionCatalogo({
  tipo,
  items,
  isLoading,
  isError,
  error,
  onReintentar,
  onCrear,
  onActualizar,
  onDesactivar,
  onReactivar,
  enviandoForm,
  cambiandoEstado,
}: {
  tipo: TipoCatalogo;
  items: ElementoCatalogo[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onReintentar: () => void;
  onCrear: (
    datos: CrearRamoInput | CrearMetodoPagoInput,
    callbacks: { onSuccess: () => void; onError: (error: unknown) => void },
  ) => void;
  onActualizar: (
    payload: { id: string; datos: { nombre: string } },
    callbacks: { onSuccess: () => void; onError: (error: unknown) => void },
  ) => void;
  onDesactivar: (
    id: string,
    callbacks: { onSuccess: () => void; onError: (e: unknown) => void },
  ) => void;
  onReactivar: (id: string, callbacks: { onError: (e: unknown) => void }) => void;
  enviandoForm: boolean;
  cambiandoEstado: boolean;
}) {
  const textos = TEXTOS[tipo];
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState<ElementoCatalogo | null>(null);
  const [porDesactivar, setPorDesactivar] = useState<ElementoCatalogo | null>(null);

  function abrirFormulario(elemento: ElementoCatalogo | null) {
    setEnEdicion(elemento);
    setFormularioAbierto(true);
  }

  return (
    <section aria-label={textos.titulo} className="min-w-0">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div className="grid gap-0.5">
            <CardTitle>{textos.titulo}</CardTitle>
            <p className="text-caption text-muted-foreground">
              {items.length} {items.length === 1 ? 'registro' : 'registros'} en el catálogo
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={() => abrirFormulario(null)}>
            <Plus aria-hidden="true" />
            {textos.botonNuevo}
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <EsqueletoTabla filas={3} />
          ) : isError ? (
            <AvisoError error={error} alReintentar={onReintentar} />
          ) : items.length === 0 ? (
            <AvisoVacio>{textos.vacio}</AvisoVacio>
          ) : (
            <ul className="m-0 list-none divide-y divide-border p-0">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="grid min-w-0 gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-label font-semibold break-words">{item.nombre}</span>
                      <InsigniaEstadoCatalogo activo={item.activo} />
                    </div>
                    <span className="cifra text-caption text-muted-foreground">{item.codigo}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="quiet"
                      aria-label={`Editar ${item.nombre}`}
                      onClick={() => abrirFormulario(item)}
                    >
                      <Pencil aria-hidden="true" className="size-4" />
                      Editar
                    </Button>
                    {item.activo ? (
                      <Button
                        type="button"
                        variant="danger-outline"
                        aria-label={`Desactivar ${item.nombre}`}
                        disabled={cambiandoEstado}
                        onClick={() => setPorDesactivar(item)}
                      >
                        <Power aria-hidden="true" className="size-4" />
                        Desactivar
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        aria-label={`Reactivar ${item.nombre}`}
                        disabled={cambiandoEstado}
                        onClick={() =>
                          onReactivar(item.id, {
                            onError: (e) =>
                              toast.error(
                                e instanceof ApiError
                                  ? e.message
                                  : `No fue posible reactivar el ${textos.singular}`,
                              ),
                          })
                        }
                      >
                        <RotateCcw aria-hidden="true" className="size-4" />
                        Reactivar
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={formularioAbierto} onOpenChange={setFormularioAbierto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{enEdicion ? `Editar ${textos.singular}` : textos.botonNuevo}</DialogTitle>
            <DialogDescription>
              {enEdicion
                ? `Actualice el nombre visible de ${enEdicion.nombre}.`
                : `Agregue un nuevo ${textos.singular} disponible para la operación.`}
            </DialogDescription>
          </DialogHeader>
          <FormularioCatalogo
            key={enEdicion?.id ?? 'nuevo'}
            tipo={tipo}
            elemento={enEdicion}
            alGuardar={() => setFormularioAbierto(false)}
            onCrear={onCrear}
            onActualizar={onActualizar}
            enviando={enviandoForm}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={porDesactivar !== null}
        onOpenChange={(abierto) => !abierto && setPorDesactivar(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Desactivar {textos.singular} «{porDesactivar?.nombre}»
            </AlertDialogTitle>
            <AlertDialogDescription>{textos.consecuenciaDesactivar}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={cambiandoEstado}
              onClick={() => {
                if (!porDesactivar) return;
                onDesactivar(porDesactivar.id, {
                  onSuccess: () => setPorDesactivar(null),
                  onError: (e) =>
                    toast.error(
                      e instanceof ApiError
                        ? e.message
                        : `No fue posible desactivar el ${textos.singular}`,
                    ),
                });
              }}
            >
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/** Pestaña «Catálogos» en Admin (HU-46): administración de ramos y métodos de pago por ADMIN. */
export function CatalogosTab() {
  const ramos = useRamosAdmin();
  const crearRamo = useCrearRamo();
  const actualizarRamo = useActualizarRamo();
  const desactivarRamo = useDesactivarRamo();
  const reactivarRamo = useReactivarRamo();

  const metodos = useMetodosPagoAdmin();
  const crearMetodo = useCrearMetodoPago();
  const actualizarMetodo = useActualizarMetodoPago();
  const desactivarMetodo = useDesactivarMetodoPago();
  const reactivarMetodo = useReactivarMetodoPago();

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <SeccionCatalogo
        tipo="ramo"
        items={ramos.data ?? []}
        isLoading={ramos.isLoading}
        isError={ramos.isError}
        error={ramos.error}
        onReintentar={() => void ramos.refetch()}
        onCrear={(datos, callbacks) => crearRamo.mutate(datos, callbacks)}
        onActualizar={(payload, callbacks) => actualizarRamo.mutate(payload, callbacks)}
        onDesactivar={(id, callbacks) => desactivarRamo.mutate(id, callbacks)}
        onReactivar={(id, callbacks) => reactivarRamo.mutate(id, callbacks)}
        enviandoForm={crearRamo.isPending || actualizarRamo.isPending}
        cambiandoEstado={desactivarRamo.isPending || reactivarRamo.isPending}
      />

      <SeccionCatalogo
        tipo="metodo"
        items={metodos.data ?? []}
        isLoading={metodos.isLoading}
        isError={metodos.isError}
        error={metodos.error}
        onReintentar={() => void metodos.refetch()}
        onCrear={(datos, callbacks) => crearMetodo.mutate(datos, callbacks)}
        onActualizar={(payload, callbacks) => actualizarMetodo.mutate(payload, callbacks)}
        onDesactivar={(id, callbacks) => desactivarMetodo.mutate(id, callbacks)}
        onReactivar={(id, callbacks) => reactivarMetodo.mutate(id, callbacks)}
        enviandoForm={crearMetodo.isPending || actualizarMetodo.isPending}
        cambiandoEstado={desactivarMetodo.isPending || reactivarMetodo.isPending}
      />
    </div>
  );
}
