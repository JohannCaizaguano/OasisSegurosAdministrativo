import type { Usuario } from '@oasis/shared';
import { KeyRound, MoreHorizontal, Pencil, Plus, UserCheck, UserX } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { toast } from 'sonner';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { iniciales, ROL_EN_PALABRAS } from '@/components/layout/cuenta';
import { Encabezado } from '@/components/layout/Encabezado';
import { Paginacion } from '@/components/Paginacion';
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
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';
import { haceTiempo } from '@/features/admin/hace-tiempo';
import { formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { DialogoContrasenaTemporal } from '../components/DialogoContrasenaTemporal';
import { FormularioUsuario } from '../components/FormularioUsuario';
import {
  useDesactivarUsuario,
  useReactivarUsuario,
  useRestablecerContrasena,
  useUsuarios,
} from '../hooks';

type AccionConfirmada = 'desactivar' | 'reactivar' | 'restablecer';

const CONFIRMACIONES: Record<
  AccionConfirmada,
  { titulo: string; descripcion: string; boton: string }
> = {
  desactivar: {
    titulo: 'Desactivar usuario',
    descripcion: 'Se cerrarán todas sus sesiones y no podrá iniciar sesión hasta reactivarlo.',
    boton: 'Desactivar',
  },
  reactivar: {
    titulo: 'Reactivar usuario',
    descripcion: 'Volverá a poder iniciar sesión.',
    boton: 'Reactivar',
  },
  restablecer: {
    titulo: 'Restablecer contraseña',
    descripcion:
      'Se generará una contraseña temporal nueva y se cerrarán todas sus sesiones. La verá una sola vez.',
    boton: 'Restablecer',
  },
};

/** El rol no es un estado (DESIGN.md §Administración): rectángulo sin icono, oro sobre la noche para el administrador. */
function EtiquetaRol({ rol }: { rol: Usuario['rol'] }) {
  const esAdmin = rol === 'ADMIN';
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit items-center rounded-sm px-[9px] text-mini font-bold tracking-[0.04em] whitespace-nowrap',
        esAdmin ? 'bg-sidebar text-sidebar-primary' : 'bg-secondary text-foreground',
      )}
    >
      {ROL_EN_PALABRAS[rol]}
    </span>
  );
}

/** Avatar de iniciales con anillo: noche con oro para el administrador, arena para el operador. */
function AvatarUsuario({ usuario }: { usuario: Usuario }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-label font-semibold outline-1 outline-offset-2 outline-border transition-[outline-color] duration-150 group-hover:outline-input',
        usuario.rol === 'ADMIN'
          ? 'bg-sidebar text-sidebar-primary'
          : 'bg-secondary text-foreground',
        !usuario.activo && 'bg-secondary text-muted-foreground',
      )}
    >
      {iniciales(usuario.nombre)}
    </span>
  );
}

interface FilaUsuarioProps {
  usuario: Usuario;
  indice: number;
  esPropia: boolean;
  alEditar: () => void;
  alConfirmar: (accion: AccionConfirmada) => void;
}

/**
 * Fila del personal: tarjeta en el teléfono y fila de 64 px desde 760 px. El lápiz asoma al pasar el
 * cursor (siempre visible al tacto y con el teclado); el menú lleva el resto de acciones.
 */
function FilaUsuario({ usuario, indice, esPropia, alEditar, alConfirmar }: FilaUsuarioProps) {
  return (
    <li
      style={{ '--i': indice } as CSSProperties}
      className="group grid animate-fila grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-lg bg-background p-3 escalonado fila-interactiva riel:min-h-16 riel:grid-cols-[auto_minmax(0,1fr)_8.5rem_8rem_10.5rem_auto] riel:rounded-none riel:border-t riel:border-border riel:bg-transparent riel:px-2 riel:py-2 riel:first:border-t-0"
    >
      <AvatarUsuario usuario={usuario} />
      <div className="grid min-w-0">
        <span className="truncate text-label font-semibold" title={usuario.nombre}>
          {usuario.nombre}
          {esPropia ? <span className="font-normal text-muted-foreground"> · usted</span> : null}
        </span>
        <span className="truncate text-caption text-muted-foreground" title={usuario.email}>
          {usuario.email}
        </span>
      </div>

      <div className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-2 riel:contents">
        <EtiquetaRol rol={usuario.rol} />
        <EstadoInsignia dominio="cuenta" estado={usuario.activo ? 'ACTIVA' : 'DESACTIVADA'} />
        <span className="text-caption text-muted-foreground riel:grid">
          <span className="cifra">Alta {formatearSoloFecha(usuario.createdAt)}</span>
          <span className="max-riel:before:content-['_·_']">{haceTiempo(usuario.createdAt)}</span>
        </span>
      </div>

      <div className="col-start-3 row-start-1 flex items-center justify-end gap-1 riel:col-start-auto riel:row-start-auto">
        <Button
          variant="quiet"
          size="icon"
          aria-label={`Editar a ${usuario.nombre}`}
          onClick={alEditar}
          className="hidden bg-transparent transition-[opacity,background-color] duration-150 hover:bg-secondary riel:inline-flex pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100"
        >
          <Pencil aria-hidden="true" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="quiet"
              size="icon"
              aria-label={`Acciones de ${usuario.nombre}`}
              data-testid={`menu-usuario-${usuario.id}`}
            >
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={alEditar}>
              <Pencil aria-hidden="true" />
              Editar
            </DropdownMenuItem>
            {!esPropia && (
              <>
                {usuario.activo ? (
                  <DropdownMenuItem onSelect={() => alConfirmar('desactivar')}>
                    <UserX aria-hidden="true" />
                    Desactivar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => alConfirmar('reactivar')}>
                    <UserCheck aria-hidden="true" />
                    Reactivar
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => alConfirmar('restablecer')}>
                  <KeyRound aria-hidden="true" />
                  Restablecer contraseña
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

export function UsuariosPage({ incrustada = false }: { incrustada?: boolean }) {
  const [pagina, setPagina] = useState(1);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [usuarioEnEdicion, setUsuarioEnEdicion] = useState<Usuario | null>(null);
  const [contrasenaTemporal, setContrasenaTemporal] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<{
    usuario: Usuario;
    accion: AccionConfirmada;
  } | null>(null);

  const consulta = useUsuarios(pagina);
  const actor = useAuthStore((estado) => estado.usuario);
  const desactivar = useDesactivarUsuario();
  const reactivar = useReactivarUsuario();
  const restablecer = useRestablecerContrasena();

  const usuarios = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const esPropia = (usuario: Usuario) => usuario.id === actor?.id;

  function mostrarError(error: unknown) {
    toast.error(error instanceof ApiError ? error.message : 'No fue posible completar la acción');
  }

  function confirmar() {
    if (!confirmacion) {
      return;
    }
    const { usuario, accion } = confirmacion;
    if (accion === 'desactivar') {
      desactivar.mutate(usuario.id, { onError: mostrarError });
      setConfirmacion(null);
    } else if (accion === 'reactivar') {
      reactivar.mutate(usuario.id, { onError: mostrarError });
      setConfirmacion(null);
    } else {
      restablecer.mutate(usuario.id, {
        onSuccess: ({ contrasenaTemporal: nueva }) => {
          setConfirmacion(null);
          setContrasenaTemporal(nueva);
        },
        onError: mostrarError,
      });
    }
  }

  function abrirFormulario(usuario: Usuario | null) {
    setUsuarioEnEdicion(usuario);
    setFormularioAbierto(true);
  }

  const confirmacionActual = confirmacion ? CONFIRMACIONES[confirmacion.accion] : null;

  const botonNuevo = (
    <Button data-testid="boton-nuevo-usuario" onClick={() => abrirFormulario(null)}>
      <Plus aria-hidden="true" />
      Nuevo usuario
    </Button>
  );

  return (
    <div className="grid gap-5">
      {incrustada ? null : (
        <Encabezado
          titulo="Usuarios"
          descripcion="Cuentas del personal del bróker: administradores y operadores."
        >
          {botonNuevo}
        </Encabezado>
      )}

      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-5 pb-3">
          <div className="grid gap-0.5">
            <h2 className="text-title font-bold" aria-live="polite">
              {meta
                ? `${meta.total} ${meta.total === 1 ? 'cuenta' : 'cuentas'} del personal`
                : 'Cuentas del personal'}
            </h2>
            <p className="text-caption text-muted-foreground">
              El correo identifica la cuenta; desactivar cierra sus sesiones sin borrar su
              historial.
            </p>
          </div>
          {incrustada ? botonNuevo : null}
        </div>
        <div className="px-3 pb-3 riel:px-5 riel:pb-4">
          {consulta.isLoading ? (
            <EsqueletoTabla />
          ) : consulta.error ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : usuarios.length === 0 ? (
            <AvisoVacio descripcion="Cree la primera cuenta con «Nuevo usuario».">
              Sin usuarios del personal
            </AvisoVacio>
          ) : (
            <ul aria-label="Usuarios del personal" className="grid gap-2 riel:gap-0">
              {usuarios.map((usuario, indice) => (
                <FilaUsuario
                  key={usuario.id}
                  usuario={usuario}
                  indice={indice}
                  esPropia={esPropia(usuario)}
                  alEditar={() => abrirFormulario(usuario)}
                  alConfirmar={(accion) => setConfirmacion({ usuario, accion })}
                />
              ))}
            </ul>
          )}
        </div>
      </Card>

      {meta && meta.totalPages > 1 && (
        <Paginacion
          pagina={pagina}
          pageSize={8}
          total={meta.total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      )}

      <Dialog
        open={formularioAbierto}
        onOpenChange={(abierto) => {
          setFormularioAbierto(abierto);
          if (!abierto) {
            setUsuarioEnEdicion(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{usuarioEnEdicion ? 'Editar usuario' : 'Nuevo usuario'}</DialogTitle>
            <DialogDescription>
              {usuarioEnEdicion
                ? 'El correo no se edita: identifica la cuenta y la bitácora.'
                : 'Se generará una contraseña temporal que se muestra una sola vez.'}
            </DialogDescription>
          </DialogHeader>
          <FormularioUsuario
            key={usuarioEnEdicion?.id ?? 'nuevo'}
            usuario={usuarioEnEdicion ?? undefined}
            actorId={actor?.id}
            alGuardar={(creado) => {
              setFormularioAbierto(false);
              setUsuarioEnEdicion(null);
              if (creado) {
                setContrasenaTemporal(creado.contrasenaTemporal);
              }
            }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={confirmacion !== null}
        onOpenChange={(abierto) => {
          if (!abierto) {
            setConfirmacion(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacionActual?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacionActual?.descripcion}
              {confirmacion ? ` Usuario: ${confirmacion.usuario.nombre}.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmar}
              disabled={restablecer.isPending}
              data-testid="confirmar-accion"
            >
              {restablecer.isPending ? 'Restableciendo…' : confirmacionActual?.boton}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DialogoContrasenaTemporal
        contrasena={contrasenaTemporal}
        alCerrar={() => setContrasenaTemporal(null)}
      />
    </div>
  );
}
