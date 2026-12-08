import type {
  ActualizarClienteInput,
  Cliente,
  CrearClienteInput,
  TipoIdentificacion,
} from '@oasis/shared';
import { actualizarClienteSchema, crearClienteSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useId, type ReactNode } from 'react';
import { useController, useForm, useWatch, type Resolver } from 'react-hook-form';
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
import { cn } from '@/lib/utils';

import { useActualizarCliente, useCrearCliente } from '../hooks';

const AYUDAS: Record<TipoIdentificacion, string> = {
  CEDULA: '10 dígitos',
  RUC: '13 dígitos terminados en 001',
  PASAPORTE: '5 a 20 letras o números',
};

const AYUDA_BLOQUEADA = 'No se puede modificar: el cliente tiene pólizas';

interface DatosFormulario {
  tipoIdentificacion: TipoIdentificacion;
  identificacion: string;
  nombres?: string;
  apellidos?: string;
  razonSocial?: string;
  representanteLegal?: string;
  email: string;
  telefono?: string;
  direccion?: string;
  contactoAlterno?: string;
}

interface FormularioClienteProps {
  cliente?: Cliente;
  alGuardar: () => void;
}

export function FormularioCliente({ cliente, alGuardar }: FormularioClienteProps) {
  const esEdicion = cliente !== undefined;
  const bloqueoIdentificacion = esEdicion && cliente.tienePolizas;
  const resolver = esEdicion
    ? zodResolver(actualizarClienteSchema)
    : zodResolver(crearClienteSchema);
  const formulario = useForm<DatosFormulario>({
    resolver: resolver as Resolver<DatosFormulario>,
    defaultValues: esEdicion
      ? {
          tipoIdentificacion: cliente.tipoIdentificacion,
          identificacion: cliente.identificacion,
          nombres: cliente.nombres,
          apellidos: cliente.apellidos,
          razonSocial: cliente.razonSocial,
          representanteLegal: cliente.representanteLegal ?? '',
          email: cliente.email,
          telefono: cliente.telefono ?? '',
          direccion: cliente.direccion ?? '',
          contactoAlterno: cliente.contactoAlterno ?? '',
        }
      : {
          tipoIdentificacion: 'CEDULA',
          identificacion: '',
          email: '',
          direccion: '',
          contactoAlterno: '',
          representanteLegal: '',
        },
    // Evita que los campos de la rama anterior viajen en el cuerpo al cambiar
    // de tipo de identificación.
    shouldUnregister: true,
    // Valida al salir de cada campo y, desde ahí, en vivo mientras se corrige.
    mode: 'onTouched',
    // El foco va al primer campo con error al enviar (DESIGN.md §Diálogos de alta).
    shouldFocusError: true,
  });

  const crear = useCrearCliente();
  const actualizar = useActualizarCliente();
  const enviando = crear.isPending || actualizar.isPending;

  // El Select no es un input nativo: `useController` lo registra para que el valor viaje al enviar.
  const { field: campoTipo } = useController({
    control: formulario.control,
    name: 'tipoIdentificacion',
  });
  const tipo = campoTipo.value;
  const { errors: errores, touchedFields } = formulario.formState;
  /** Válido en vivo: ya se salió del campo una vez y no tiene error. */
  const esValido = (campo: keyof DatosFormulario) =>
    Boolean(touchedFields[campo]) && !errores[campo];

  function manejarError(error: unknown) {
    const detalle =
      error instanceof ApiError ? (error.details as { campo?: string } | undefined) : undefined;
    if (detalle?.campo === 'identificacion') {
      formulario.setError('identificacion', {
        message: error instanceof Error ? error.message : 'Identificación duplicada',
      });
      return;
    }
    toast.error(
      error instanceof ApiError
        ? error.message
        : esEdicion
          ? 'No fue posible guardar los cambios'
          : 'No fue posible crear el cliente',
    );
  }

  const telefono = useWatch({ control: formulario.control, name: 'telefono' });
  const direccion = useWatch({ control: formulario.control, name: 'direccion' });
  const contactoAlterno = useWatch({ control: formulario.control, name: 'contactoAlterno' });
  const representanteLegal = useWatch({ control: formulario.control, name: 'representanteLegal' });
  const claseCampo = 'pr-11 focus-visible:pr-[43px]';

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={formulario.handleSubmit((datos) => {
        if (esEdicion) {
          actualizar.mutate(
            { id: cliente.id, datos: datos as ActualizarClienteInput },
            { onSuccess: alGuardar, onError: manejarError },
          );
          return;
        }
        crear.mutate(datos as CrearClienteInput, { onSuccess: alGuardar, onError: manejarError });
      })}
    >
      <Seccion
        titulo="Datos de identificación"
        descripcion="La cédula y el RUC se comprueban antes de guardar."
      >
        <Campo
          id="tipo-identificacion"
          label="Tipo de identificación"
          ayuda="Cédula para personas, RUC para sociedades y pasaporte para extranjeros."
          error={errores.tipoIdentificacion?.message}
        >
          {(atributos) => (
            <Select
              value={campoTipo.value}
              disabled={bloqueoIdentificacion}
              onValueChange={(valor) => {
                campoTipo.onChange(valor);
                // El mensaje de identificación depende del tipo: se revalida al cambiarlo.
                if (formulario.getValues('identificacion')) {
                  void formulario.trigger('identificacion');
                }
              }}
            >
              <SelectTrigger {...atributos}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CEDULA">Cédula</SelectItem>
                <SelectItem value="RUC">RUC</SelectItem>
                <SelectItem value="PASAPORTE">Pasaporte</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Campo>
        <Campo
          id="identificacion"
          label="Identificación"
          error={errores.identificacion?.message}
          ayuda={bloqueoIdentificacion ? AYUDA_BLOQUEADA : AYUDAS[tipo]}
          valido={bloqueoIdentificacion ? undefined : esValido('identificacion')}
        >
          {(atributos) => (
            <Input
              {...atributos}
              inputMode={tipo === 'PASAPORTE' ? 'text' : 'numeric'}
              autoComplete="off"
              placeholder={AYUDAS[tipo]}
              className={cn('cifra', bloqueoIdentificacion ? undefined : claseCampo)}
              {...formulario.register('identificacion', { disabled: bloqueoIdentificacion })}
            />
          )}
        </Campo>
        {tipo === 'RUC' ? (
          <div className="grid gap-4">
            <Campo
              id="razonSocial"
              label="Razón social"
              error={errores.razonSocial?.message}
              ayuda="Como consta en el RUC."
              valido={esValido('razonSocial')}
            >
              {(atributos) => (
                <Input
                  {...atributos}
                  autoComplete="organization"
                  className={claseCampo}
                  {...formulario.register('razonSocial')}
                />
              )}
            </Campo>
            <Campo
              id="representanteLegal"
              label="Representante legal"
              error={errores.representanteLegal?.message}
              ayuda="Opcional. Nombre del representante legal, hasta 150 caracteres."
              valido={representanteLegal ? esValido('representanteLegal') : undefined}
            >
              {(atributos) => (
                <Input
                  {...atributos}
                  maxLength={150}
                  className={claseCampo}
                  {...formulario.register('representanteLegal')}
                />
              )}
            </Campo>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="nombres"
              label="Nombres"
              ayuda="Como constan en la cédula."
              error={errores.nombres?.message}
              valido={esValido('nombres')}
            >
              {(atributos) => (
                <Input
                  {...atributos}
                  autoComplete="given-name"
                  className={claseCampo}
                  {...formulario.register('nombres')}
                />
              )}
            </Campo>
            <Campo
              id="apellidos"
              label="Apellidos"
              ayuda="Como constan en la cédula."
              error={errores.apellidos?.message}
              valido={esValido('apellidos')}
            >
              {(atributos) => (
                <Input
                  {...atributos}
                  autoComplete="family-name"
                  className={claseCampo}
                  {...formulario.register('apellidos')}
                />
              )}
            </Campo>
          </div>
        )}
      </Seccion>

      <Seccion
        titulo="Datos de contacto"
        descripcion="Al correo llegan la validación de cada pago y los recordatorios."
      >
        <Campo
          id="email"
          label="Correo electrónico"
          ayuda="Aquí llegan la validación de cada pago y los recordatorios."
          error={errores.email?.message}
          valido={esValido('email')}
        >
          {(atributos) => (
            <Input
              {...atributos}
              type="email"
              autoComplete="email"
              className={claseCampo}
              {...formulario.register('email')}
            />
          )}
        </Campo>
        <Campo
          id="telefono"
          label="Teléfono"
          error={errores.telefono?.message}
          ayuda="Opcional. Celular o convencional, al menos 7 dígitos."
          valido={telefono ? esValido('telefono') : undefined}
        >
          {(atributos) => (
            <Input
              {...atributos}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className={claseCampo}
              {...formulario.register('telefono')}
            />
          )}
        </Campo>
        <Campo
          id="direccion"
          label="Dirección"
          error={errores.direccion?.message}
          ayuda="Opcional. Hasta 250 caracteres."
          valido={direccion ? esValido('direccion') : undefined}
        >
          {(atributos) => (
            <Input
              {...atributos}
              maxLength={250}
              autoComplete="street-address"
              className={claseCampo}
              {...formulario.register('direccion')}
            />
          )}
        </Campo>
        <Campo
          id="contactoAlterno"
          label="Contacto alterno"
          error={errores.contactoAlterno?.message}
          ayuda="Opcional. Persona o teléfono de respaldo, hasta 150 caracteres."
          valido={contactoAlterno ? esValido('contactoAlterno') : undefined}
        >
          {(atributos) => (
            <Input
              {...atributos}
              maxLength={150}
              className={claseCampo}
              {...formulario.register('contactoAlterno')}
            />
          )}
        </Campo>
      </Seccion>

      <DialogFooter>
        <Button type="submit" disabled={enviando} data-testid="boton-guardar-cliente">
          {enviando ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Guardar cliente'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Bloque del formulario con su título: `fieldset` para que el grupo se anuncie con su nombre. */
function Seccion({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion: string;
  children: ReactNode;
}) {
  const idDescripcion = useId();

  return (
    <fieldset aria-describedby={idDescripcion} className="m-0 grid min-w-0 gap-4 border-0 p-0">
      <legend className="mb-1 p-0 font-heading text-title font-bold">{titulo}</legend>
      <p id={idDescripcion} className="text-caption text-muted-foreground">
        {descripcion}
      </p>
      {children}
    </fieldset>
  );
}
