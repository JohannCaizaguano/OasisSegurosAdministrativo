import type { DireccionOrden, OrdenarUsuariosPor, Usuario } from '@oasis/shared';
import {
  ArrowDown,
  ArrowUp,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { EtiquetaRol } from '@/components/EtiquetaRol';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { iniciales } from '@/components/layout/cuenta';
import { Encabezado } from '@/components/layout/Encabezado';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { haceTiempo } from '@/features/admin/hace-tiempo';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFecha, formatearSoloFecha } from '@/lib/format';

import { CuentasClientesTab } from '../components/CuentasClientesTab';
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

const COLUMNAS: ColumnaLista[] = [
  { clave: 'rol', encabezado: 'Rol', oculta: 'medio' },
  { clave: 'estado', encabezado: 'Estado' },
  { clave: 'ultimoIngreso', encabezado: 'Último ingreso', oculta: 'medio' },
  { clave: 'alta', encabezado: 'Alta', oculta: 'escritorio' },
  { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
];

interface AccionesProps {
  usuario: Usuario;
  esPropia: boolean;
  alEditar: () => void;
  alConfirmar: (accion: AccionConfirmada) => void;
}

/** El lápiz y el menú de cada fila: editar siempre; desactivar y restablecer, solo a los demás. */
function AccionesUsuario({ usuario, esPropia, alEditar, alConfirmar }: AccionesProps) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        variant="quiet"
        size="icon"
        aria-label={`Editar a ${usuario.nombre}`}
        onClick={alEditar}
        className="bg-transparent hover:bg-secondary"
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
  );
}

export function UsuariosPage({ incrustada = false }: { incrustada?: boolean }) {
  const [vista, setVista] = useState<'personal' | 'clientes'>('personal');
  const [pagina, setPagina] = useState(1);
  const [ordenarPor, setOrdenarPor] = useState<OrdenarUsuariosPor>('createdAt');
  const [direccion, setDireccion] = useState<DireccionOrden>('desc');
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [usuarioEnEdicion, setUsuarioEnEdicion] = useState<Usuario | null>(null);
  const [contrasenaTemporal, setContrasenaTemporal] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<{
    usuario: Usuario;
    accion: AccionConfirmada;
  } | null>(null);

  const consulta = useUsuarios(pagina, { ordenarPor, direccion });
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

  const filas: FilaLista[] = usuarios.map((usuario) => ({
    id: usuario.id,
    identidad: {
      avatar: { texto: iniciales(usuario.nombre) },
      titulo: (
        <>
          {usuario.nombre}
          {esPropia(usuario) ? (
            <span className="font-normal text-muted-foreground"> · usted</span>
          ) : null}
        </>
      ),
      tituloTexto: usuario.nombre,
      apoyo: usuario.cargo ? `${usuario.email} · ${usuario.cargo}` : usuario.email,
    },
    // En el teléfono la fila conserva identidad, estado y acción; la antigüedad va en palabras.
    resumen: (
      <span>
        Último ingreso:{' '}
        {usuario.ultimoIngresoEn ? (
          <span className="cifra">{formatearFecha(usuario.ultimoIngresoEn)}</span>
        ) : (
          'Nunca'
        )}
      </span>
    ),
    celdas: [
      <EtiquetaRol rol={usuario.rol} />,
      <EstadoInsignia dominio="cuenta" estado={usuario.activo ? 'ACTIVA' : 'DESACTIVADA'} />,
      usuario.ultimoIngresoEn ? (
        <span className="grid text-caption text-muted-foreground">
          <span className="cifra text-foreground">{formatearFecha(usuario.ultimoIngresoEn)}</span>
          <span>{haceTiempo(usuario.ultimoIngresoEn)}</span>
        </span>
      ) : (
        <span className="text-caption text-muted-foreground">Nunca</span>
      ),
      <span className="grid text-caption text-muted-foreground">
        <span className="cifra text-foreground">Alta {formatearSoloFecha(usuario.createdAt)}</span>
        <span>{haceTiempo(usuario.createdAt)}</span>
      </span>,
      <AccionesUsuario
        usuario={usuario}
        esPropia={esPropia(usuario)}
        alEditar={() => abrirFormulario(usuario)}
        alConfirmar={(accion) => setConfirmacion({ usuario, accion })}
      />,
    ],
  }));

  return (
    <div className="grid gap-5">
      {incrustada ? null : (
        <Encabezado
          titulo="Usuarios"
          descripcion="Cuentas del personal del bróker y cuentas de clientes del portal."
        >
          {vista === 'personal' ? botonNuevo : null}
        </Encabezado>
      )}

      <div role="group" aria-label="Tipo de cuentas" className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={vista === 'personal' ? 'primary' : 'secondary'}
          aria-pressed={vista === 'personal'}
          onClick={() => setVista('personal')}
        >
          Personal
        </Button>
        <Button
          type="button"
          variant={vista === 'clientes' ? 'primary' : 'secondary'}
          aria-pressed={vista === 'clientes'}
          onClick={() => setVista('clientes')}
        >
          Cuentas de clientes
        </Button>
      </div>

      {vista === 'clientes' ? (
        <CuentasClientesTab />
      ) : (
        <>
          <Card className="min-w-0">
            <div className="grid gap-4 p-5 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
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

              <div className="flex flex-wrap items-end gap-3">
                <div className="grid w-full gap-1.5 sm:w-52">
                  <Label htmlFor="ordenar-usuarios-personal">Ordenar por</Label>
                  <Select
                    value={ordenarPor}
                    onValueChange={(valor) => {
                      setOrdenarPor(valor as OrdenarUsuariosPor);
                      setPagina(1);
                    }}
                  >
                    <SelectTrigger id="ordenar-usuarios-personal">
                      <SelectValue placeholder="Ordenar por" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="createdAt">Fecha de alta</SelectItem>
                      <SelectItem value="ultimoIngresoEn">Último ingreso</SelectItem>
                      <SelectItem value="nombre">Nombre</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={
                    direccion === 'asc'
                      ? 'Orden ascendente; cambiar a descendente'
                      : 'Orden descendente; cambiar a ascendente'
                  }
                  data-testid="boton-direccion-personal"
                  onClick={() => {
                    setDireccion((actual) => (actual === 'asc' ? 'desc' : 'asc'));
                    setPagina(1);
                  }}
                >
                  {direccion === 'asc' ? (
                    <>
                      <ArrowUp aria-hidden="true" />
                      Ascendente
                    </>
                  ) : (
                    <>
                      <ArrowDown aria-hidden="true" />
                      Descendente
                    </>
                  )}
                </Button>
              </div>
            </div>
            <div className="px-3 pb-3 riel:px-5 riel:pb-4">
              {consulta.isLoading ? (
                <EsqueletoTabla />
              ) : consulta.error ? (
                <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
              ) : filas.length === 0 ? (
                <AvisoVacio descripcion="Cree la primera cuenta con «Nuevo usuario».">
                  Sin usuarios del personal
                </AvisoVacio>
              ) : (
                <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Usuarios del personal" />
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
        </>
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
                ? 'Actualice los datos de la cuenta del personal.'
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
