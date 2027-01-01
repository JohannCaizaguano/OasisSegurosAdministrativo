import {
  corregirCorreoSchema,
  type CorregirCorreoInput,
  type CuentaClienteItem,
  type DireccionOrden,
  type EstadoCuenta,
  type OrdenarUsuariosPor,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDown,
  ArrowUp,
  KeyRound,
  Mail,
  MoreHorizontal,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
import { iniciales } from '@/components/layout/cuenta';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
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
import { formatearFecha, formatearSoloFecha } from '@/lib/format';

import {
  useCorregirCorreoCliente,
  useCuentasCliente,
  useDesactivarCuentaCliente,
  useReactivarCuentaCliente,
  useRestablecerContrasenaCliente,
} from '../hooks';
import { DialogoContrasenaTemporal } from './DialogoContrasenaTemporal';

type AccionCuenta = 'desactivar' | 'reactivar' | 'restablecer';
type FiltroEstado = 'TODAS' | 'ACTIVAS' | 'DESACTIVADAS';

const CONFIRMACIONES: Record<
  AccionCuenta,
  { titulo: string; descripcion: string; boton: string; peligro?: boolean }
> = {
  desactivar: {
    titulo: 'Desactivar cuenta de cliente',
    descripcion:
      'Se cerrarán sus sesiones en el portal y no podrá iniciar sesión hasta reactivarla. Esto no desactiva al cliente ni afecta sus pólizas.',
    boton: 'Desactivar cuenta',
    peligro: true,
  },
  reactivar: {
    titulo: 'Reactivar cuenta de cliente',
    descripcion: 'El cliente volverá a poder iniciar sesión en el portal con su contraseña actual.',
    boton: 'Reactivar cuenta',
  },
  restablecer: {
    titulo: 'Restablecer contraseña',
    descripcion:
      'Se generará una contraseña temporal nueva y se cerrarán sus sesiones. La verá una sola vez.',
    boton: 'Restablecer',
  },
};

const COLUMNAS: ColumnaLista[] = [
  { clave: 'cliente', encabezado: 'Cliente', oculta: 'medio' },
  { clave: 'estado', encabezado: 'Estado' },
  { clave: 'ultimoIngreso', encabezado: 'Último ingreso', oculta: 'medio' },
  { clave: 'alta', encabezado: 'Alta', oculta: 'escritorio' },
  { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
];

function estadoDe(cuenta: CuentaClienteItem): EstadoCuenta {
  if (!cuenta.activo) {
    return 'DESACTIVADA';
  }
  return cuenta.debeCambiarContrasena ? 'PENDIENTE_PRIMER_INGRESO' : 'ACTIVA';
}

function DialogoCorregirCorreoCliente({
  cuenta,
  alCerrar,
}: {
  cuenta: CuentaClienteItem | null;
  alCerrar: () => void;
}) {
  const corregir = useCorregirCorreoCliente();
  const formulario = useForm<CorregirCorreoInput>({
    resolver: zodResolver(corregirCorreoSchema),
    values: { email: cuenta?.email ?? '' },
  });
  const errores = formulario.formState.errors;

  return (
    <Dialog
      open={cuenta !== null}
      onOpenChange={(abierto) => {
        if (!abierto && !corregir.isPending) {
          formulario.clearErrors();
          alCerrar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Corregir correo de cuenta</DialogTitle>
          <DialogDescription>
            {cuenta
              ? `Cambiar el correo de acceso de ${cuenta.nombre} cerrará todas sus sesiones en el portal.`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={formulario.handleSubmit((datos) => {
            if (!cuenta) {
              return;
            }
            corregir.mutate(
              { id: cuenta.id, datos },
              {
                onSuccess: () => alCerrar(),
                onError: (error) => {
                  const detalle =
                    error instanceof ApiError
                      ? (error.details as { campo?: string } | undefined)
                      : undefined;
                  if (detalle?.campo === 'email') {
                    formulario.setError('email', {
                      message: error instanceof Error ? error.message : 'Correo inválido',
                    });
                    return;
                  }
                  toast.error(
                    error instanceof ApiError
                      ? error.message
                      : 'No fue posible actualizar el correo',
                  );
                },
              },
            );
          })}
        >
          <div className="grid gap-2">
            <Label htmlFor="corregir-correo-cliente">Nuevo correo electrónico</Label>
            <Input
              id="corregir-correo-cliente"
              type="email"
              autoComplete="off"
              aria-invalid={errores.email ? true : undefined}
              aria-describedby={errores.email ? 'corregir-correo-cliente-error' : undefined}
              {...formulario.register('email')}
            />
            {errores.email && (
              <p
                id="corregir-correo-cliente-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.email.message}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="quiet" disabled={corregir.isPending} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={corregir.isPending}>
              {corregir.isPending ? 'Guardando…' : 'Guardar correo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * HU-60 / HU-62: gestión de cuentas CLIENTE del portal (solo ADMIN), con último ingreso y ordenamiento.
 */
export function CuentasClientesTab() {
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>('TODAS');
  const [ordenarPor, setOrdenarPor] = useState<OrdenarUsuariosPor>('createdAt');
  const [direccion, setDireccion] = useState<DireccionOrden>('desc');
  const [cuentaCorreoEnEdicion, setCuentaCorreoEnEdicion] = useState<CuentaClienteItem | null>(
    null,
  );
  const [confirmacion, setConfirmacion] = useState<{
    cuenta: CuentaClienteItem;
    accion: AccionCuenta;
  } | null>(null);
  const [resultadoContrasena, setResultadoContrasena] = useState<{
    contrasena: string;
    correoEnviado: boolean;
  } | null>(null);

  const activoParam =
    estadoFiltro === 'ACTIVAS' ? true : estadoFiltro === 'DESACTIVADAS' ? false : undefined;
  const qLimpia = busqueda.trim() || undefined;

  const consulta = useCuentasCliente({
    page: pagina,
    pageSize: 8,
    q: qLimpia,
    activo: activoParam,
    ordenarPor,
    direccion,
  });
  const restablecer = useRestablecerContrasenaCliente();
  const desactivar = useDesactivarCuentaCliente();
  const reactivar = useReactivarCuentaCliente();

  const cuentas = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const hayFiltros = qLimpia !== undefined || estadoFiltro !== 'TODAS';
  const confirmacionActual = confirmacion ? CONFIRMACIONES[confirmacion.accion] : null;
  const enCurso = restablecer.isPending || desactivar.isPending || reactivar.isPending;

  function mostrarError(error: unknown) {
    toast.error(error instanceof ApiError ? error.message : 'No fue posible completar la acción');
  }

  function confirmar() {
    if (!confirmacion) {
      return;
    }
    const { cuenta, accion } = confirmacion;
    if (accion === 'desactivar') {
      desactivar.mutate(cuenta.id, {
        onSuccess: () => setConfirmacion(null),
        onError: mostrarError,
      });
    } else if (accion === 'reactivar') {
      reactivar.mutate(cuenta.id, {
        onSuccess: () => setConfirmacion(null),
        onError: mostrarError,
      });
    } else {
      restablecer.mutate(cuenta.id, {
        onSuccess: (respuesta) => {
          setConfirmacion(null);
          setResultadoContrasena({
            contrasena: respuesta.contrasenaTemporal,
            correoEnviado: respuesta.correoEnviado,
          });
        },
        onError: mostrarError,
      });
    }
  }

  const filas: FilaLista[] = cuentas.map((cuenta) => ({
    id: cuenta.id,
    identidad: {
      avatar: { texto: iniciales(cuenta.nombre) },
      titulo: cuenta.nombre,
      apoyo: cuenta.email,
    },
    resumen: (
      <span className="cifra">
        {cuenta.clienteIdentificacion} · Último ingreso:{' '}
        {cuenta.ultimoIngresoEn ? formatearFecha(cuenta.ultimoIngresoEn) : 'Nunca'}
      </span>
    ),
    celdas: [
      <div className="grid min-w-0">
        <Link
          viewTransition
          to={`/clientes/${cuenta.clienteId}`}
          className="truncate text-label font-semibold text-link underline underline-offset-3 hover:decoration-2"
        >
          {cuenta.clienteNombre}
        </Link>
        <span className="cifra text-caption text-muted-foreground">
          {cuenta.clienteIdentificacion}
        </span>
      </div>,
      <EstadoInsignia dominio="cuenta" estado={estadoDe(cuenta)} />,
      cuenta.ultimoIngresoEn ? (
        <span className="grid text-caption text-muted-foreground">
          <span className="cifra text-foreground">{formatearFecha(cuenta.ultimoIngresoEn)}</span>
          <span>{haceTiempo(cuenta.ultimoIngresoEn)}</span>
        </span>
      ) : (
        <span className="text-caption text-muted-foreground">Nunca</span>
      ),
      <span className="grid text-caption text-muted-foreground">
        <span className="cifra text-foreground">Alta {formatearSoloFecha(cuenta.createdAt)}</span>
        <span>{haceTiempo(cuenta.createdAt)}</span>
      </span>,
      <div className="flex items-center justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="quiet"
              size="icon"
              aria-label={`Acciones de la cuenta de ${cuenta.nombre}`}
              data-testid={`menu-cuenta-cliente-${cuenta.id}`}
            >
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setCuentaCorreoEnEdicion(cuenta)}>
              <Mail aria-hidden="true" />
              Corregir correo
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setConfirmacion({ cuenta, accion: 'restablecer' })}>
              <KeyRound aria-hidden="true" />
              Restablecer contraseña
            </DropdownMenuItem>
            {cuenta.activo ? (
              <DropdownMenuItem
                onSelect={() => setConfirmacion({ cuenta, accion: 'desactivar' })}
                className="text-destructive"
              >
                <UserX aria-hidden="true" />
                Desactivar cuenta
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => setConfirmacion({ cuenta, accion: 'reactivar' })}>
                <UserCheck aria-hidden="true" />
                Reactivar cuenta
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>,
    ],
  }));

  return (
    <div className="grid gap-5">
      <Card className="min-w-0">
        <div className="grid gap-4 p-5 pb-3">
          <div className="grid gap-0.5">
            <h2 className="text-title font-bold" aria-live="polite">
              {meta
                ? `${meta.total} ${meta.total === 1 ? 'cuenta de cliente' : 'cuentas de clientes'}`
                : 'Cuentas de clientes'}
            </h2>
            <p className="text-caption text-muted-foreground">
              Cuentas con acceso al portal del cliente. Desactivar una cuenta cierra sus sesiones
              sin desactivar al cliente.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-1.5 sm:max-w-xs">
              <Label htmlFor="buscar-cuentas-clientes">Buscar</Label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="buscar-cuentas-clientes"
                  type="search"
                  placeholder="Nombre, correo o identificación"
                  value={busqueda}
                  onChange={(evento) => {
                    setBusqueda(evento.target.value);
                    setPagina(1);
                  }}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="grid w-full gap-1.5 sm:w-48">
              <Label htmlFor="filtro-estado-cuentas-clientes">Estado</Label>
              <Select
                value={estadoFiltro}
                onValueChange={(valor) => {
                  setEstadoFiltro(valor as FiltroEstado);
                  setPagina(1);
                }}
              >
                <SelectTrigger id="filtro-estado-cuentas-clientes">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TODAS">Todos los estados</SelectItem>
                  <SelectItem value="ACTIVAS">Activas</SelectItem>
                  <SelectItem value="DESACTIVADAS">Desactivadas</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid w-full gap-1.5 sm:w-52">
              <Label htmlFor="ordenar-cuentas-clientes">Ordenar por</Label>
              <Select
                value={ordenarPor}
                onValueChange={(valor) => {
                  setOrdenarPor(valor as OrdenarUsuariosPor);
                  setPagina(1);
                }}
              >
                <SelectTrigger id="ordenar-cuentas-clientes">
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
              data-testid="boton-direccion-clientes"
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
            <AvisoVacio
              descripcion={
                hayFiltros
                  ? 'Pruebe con otro término de búsqueda o cambie el filtro de estado.'
                  : 'Cree una cuenta desde la ficha de cada cliente para darle acceso al portal.'
              }
              accion={
                hayFiltros ? (
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    onClick={() => {
                      setBusqueda('');
                      setEstadoFiltro('TODAS');
                      setPagina(1);
                    }}
                  >
                    Quitar filtros
                  </Button>
                ) : undefined
              }
            >
              {hayFiltros ? 'Sin cuentas que coincidan con los filtros' : 'Sin cuentas de clientes'}
            </AvisoVacio>
          ) : (
            <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Cuentas de clientes" />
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

      <AlertDialog
        open={confirmacion !== null}
        onOpenChange={(abierto) => {
          if (!abierto && !enCurso) {
            setConfirmacion(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacionActual?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacionActual?.descripcion}
              {confirmacion ? ` Cuenta: ${confirmacion.cuenta.email}.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={enCurso}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant={confirmacionActual?.peligro ? 'danger' : 'primary'}
              onClick={confirmar}
              disabled={enCurso}
              data-testid="confirmar-accion-cuenta-cliente"
            >
              {enCurso ? 'Procesando…' : confirmacionActual?.boton}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DialogoCorregirCorreoCliente
        cuenta={cuentaCorreoEnEdicion}
        alCerrar={() => setCuentaCorreoEnEdicion(null)}
      />

      <DialogoContrasenaTemporal
        contrasena={resultadoContrasena?.contrasena ?? null}
        correoEnviado={resultadoContrasena?.correoEnviado}
        alCerrar={() => setResultadoContrasena(null)}
      />
    </div>
  );
}
