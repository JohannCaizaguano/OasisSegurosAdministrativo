import type { ActualizarUsuarioInput, RolPersonal, Usuario, UsuarioCreado } from '@oasis/shared';
import { actualizarUsuarioSchema, crearUsuarioSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type Resolver } from 'react-hook-form';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';

import { useCrearUsuario, useEditarUsuario } from '../hooks';

const ROLES: { valor: RolPersonal; titulo: string; descripcion: string }[] = [
  {
    valor: 'OPERADOR',
    titulo: 'Operador',
    descripcion: 'Registra clientes, pólizas y pagos, y valida los pagos.',
  },
  {
    valor: 'ADMIN',
    titulo: 'Administrador',
    descripcion: 'Además gestiona usuarios, aseguradoras, recibos y la bitácora.',
  },
];

interface DatosFormulario {
  email?: string;
  nombre: string;
  rol: RolPersonal;
}

interface FormularioUsuarioProps {
  usuario?: Usuario;
  actorId?: string;
  alGuardar: (creado?: UsuarioCreado) => void;
}

export function FormularioUsuario({ usuario, actorId, alGuardar }: FormularioUsuarioProps) {
  const esEdicion = usuario !== undefined;
  const esPropio = usuario?.id === actorId;
  const resolver = esEdicion
    ? zodResolver(actualizarUsuarioSchema)
    : zodResolver(crearUsuarioSchema);
  const formulario = useForm<DatosFormulario>({
    resolver: resolver as Resolver<DatosFormulario>,
    defaultValues: esEdicion
      ? { nombre: usuario.nombre, rol: usuario.rol as RolPersonal }
      : { email: '', nombre: '', rol: 'OPERADOR' },
  });

  const crear = useCrearUsuario();
  const editar = useEditarUsuario();
  const errores = formulario.formState.errors;
  const enviando = crear.isPending || editar.isPending;

  function manejarError(error: unknown) {
    const detalle =
      error instanceof ApiError ? (error.details as { campo?: string } | undefined) : undefined;
    if (detalle?.campo === 'email') {
      formulario.setError('email', {
        message: error instanceof Error ? error.message : 'Correo duplicado',
      });
      return;
    }
    toast.error(error instanceof ApiError ? error.message : 'No fue posible guardar el usuario');
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={formulario.handleSubmit((datos) => {
        if (esEdicion && usuario) {
          const cambios: ActualizarUsuarioInput = { nombre: datos.nombre };
          // Enviar el rol solo si cambió evita cerrar sesiones al editar solo el nombre.
          if (datos.rol !== usuario.rol) {
            cambios.rol = datos.rol;
          }
          editar.mutate(
            { id: usuario.id, datos: cambios },
            { onSuccess: () => alGuardar(), onError: manejarError },
          );
          return;
        }
        crear.mutate(
          { email: datos.email ?? '', nombre: datos.nombre, rol: datos.rol },
          { onSuccess: (creado) => alGuardar(creado), onError: manejarError },
        );
      })}
    >
      {!esEdicion && (
        <div className="grid gap-2">
          <Label htmlFor="usuario-email">Correo electrónico</Label>
          <Input
            id="usuario-email"
            type="email"
            autoComplete="off"
            aria-invalid={errores.email ? true : undefined}
            aria-describedby={errores.email ? 'usuario-email-error' : undefined}
            {...formulario.register('email')}
          />
          {errores.email && (
            <p
              id="usuario-email-error"
              role="alert"
              className="text-caption font-medium text-destructive"
            >
              {errores.email.message}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="usuario-nombre">Nombre</Label>
        <Input
          id="usuario-nombre"
          aria-invalid={errores.nombre ? true : undefined}
          aria-describedby={errores.nombre ? 'usuario-nombre-error' : undefined}
          {...formulario.register('nombre')}
        />
        {errores.nombre && (
          <p
            id="usuario-nombre-error"
            role="alert"
            className="text-caption font-medium text-destructive"
          >
            {errores.nombre.message}
          </p>
        )}
      </div>
      <fieldset
        className="grid gap-2"
        disabled={esPropio}
        aria-describedby={
          [esPropio && 'usuario-rol-ayuda', errores.rol && 'usuario-rol-error']
            .filter(Boolean)
            .join(' ') || undefined
        }
      >
        <legend className="mb-2 text-label font-semibold">Rol</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ROLES.map(({ valor, titulo, descripcion }) => (
            <label
              key={valor}
              className="flex min-h-control cursor-pointer items-start gap-3 rounded-md bg-card p-3 shadow-sm transition-[box-shadow,background-color] duration-150 hover:bg-background has-checked:shadow-[0_0_0_2px_var(--foreground)] has-disabled:cursor-not-allowed has-disabled:opacity-60 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                value={valor}
                className="mt-0.5 size-[18px] shrink-0 focus-visible:outline-none"
                {...formulario.register('rol')}
              />
              <span className="grid gap-0.5">
                <span className="text-label font-semibold">{titulo}</span>
                <span className="text-caption text-muted-foreground">{descripcion}</span>
              </span>
            </label>
          ))}
        </div>
        {esPropio && (
          <p id="usuario-rol-ayuda" className="text-caption text-muted-foreground">
            No puede cambiar su propio rol.
          </p>
        )}
        {errores.rol && (
          <p
            id="usuario-rol-error"
            role="alert"
            className="text-caption font-medium text-destructive"
          >
            {errores.rol.message}
          </p>
        )}
      </fieldset>
      <DialogFooter>
        <Button type="submit" disabled={enviando} data-testid="boton-guardar-usuario">
          {enviando ? 'Guardando…' : esEdicion ? 'Guardar cambios' : 'Crear usuario'}
        </Button>
      </DialogFooter>
    </form>
  );
}
