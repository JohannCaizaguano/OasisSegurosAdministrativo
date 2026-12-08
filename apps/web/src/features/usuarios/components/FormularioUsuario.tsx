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
  cargo?: string;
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
      ? {
          email: usuario.email,
          nombre: usuario.nombre,
          cargo: usuario.cargo ?? '',
          rol: usuario.rol as RolPersonal,
        }
      : { email: '', nombre: '', cargo: '', rol: 'OPERADOR' },
  });

  const crear = useCrearUsuario();
  const editar = useEditarUsuario();
  const errores = formulario.formState.errors;
  const enviando = crear.isPending || editar.isPending;

  function manejarError(error: unknown) {
    const detalle =
      error instanceof ApiError ? (error.details as { campo?: string } | undefined) : undefined;
    if (detalle?.campo === 'email' || detalle?.campo === 'nombre' || detalle?.campo === 'cargo') {
      formulario.setError(detalle.campo, {
        message: error instanceof Error ? error.message : 'Valor inválido',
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
          const emailNormalizado = datos.email?.trim().toLowerCase();
          // Enviar correo o rol solo si cambió evita cerrar sesiones al editar solo nombre o cargo.
          if (emailNormalizado && emailNormalizado !== usuario.email.toLowerCase()) {
            cambios.email = emailNormalizado;
          }
          const cargoNormalizado = datos.cargo?.trim() || null;
          if (cargoNormalizado !== (usuario.cargo ?? null)) {
            cambios.cargo = cargoNormalizado;
          }
          if (datos.rol !== usuario.rol) {
            cambios.rol = datos.rol;
          }
          editar.mutate(
            { id: usuario.id, datos: cambios },
            { onSuccess: () => alGuardar(), onError: manejarError },
          );
          return;
        }
        const cargoNormalizado = datos.cargo?.trim() || undefined;
        crear.mutate(
          {
            email: datos.email ?? '',
            nombre: datos.nombre,
            rol: datos.rol,
            ...(cargoNormalizado ? { cargo: cargoNormalizado } : {}),
          },
          { onSuccess: (creado) => alGuardar(creado), onError: manejarError },
        );
      })}
    >
      <div className="grid gap-2">
        <Label htmlFor="usuario-email">Correo electrónico</Label>
        <Input
          id="usuario-email"
          type="email"
          autoComplete="off"
          aria-invalid={errores.email ? true : undefined}
          aria-describedby={
            [esEdicion && 'usuario-email-ayuda', errores.email && 'usuario-email-error']
              .filter(Boolean)
              .join(' ') || undefined
          }
          {...formulario.register('email')}
        />
        {esEdicion && (
          <p id="usuario-email-ayuda" className="text-caption text-muted-foreground">
            Cambiar el correo cerrará todas las sesiones activas del usuario.
          </p>
        )}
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
      <div className="grid gap-2">
        <Label htmlFor="usuario-cargo">Cargo</Label>
        <Input
          id="usuario-cargo"
          maxLength={60}
          aria-invalid={errores.cargo ? true : undefined}
          aria-describedby={['usuario-cargo-ayuda', errores.cargo && 'usuario-cargo-error']
            .filter(Boolean)
            .join(' ')}
          {...formulario.register('cargo')}
        />
        <p id="usuario-cargo-ayuda" className="text-caption text-muted-foreground">
          Opcional. Hasta 60 caracteres.
        </p>
        {errores.cargo && (
          <p
            id="usuario-cargo-error"
            role="alert"
            className="text-caption font-medium text-destructive"
          >
            {errores.cargo.message}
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
