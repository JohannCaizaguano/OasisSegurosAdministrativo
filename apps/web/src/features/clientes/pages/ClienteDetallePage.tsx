import {
  aCentavos,
  aMonto,
  crearNotaClienteSchema,
  type ClienteDetalle,
  type CrearNotaClienteInput,
  type Poliza,
  type ReciboResumen,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Briefcase,
  CalendarDays,
  FileText,
  IdCard,
  KeyRound,
  Mail,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Phone,
  Printer,
  TriangleAlert,
  UserCheck,
  UserRound,
  UserRoundPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Migas } from '@/components/layout/Migas';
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
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { PagosRecientes } from '@/features/pagos/components/PagosRecientes';
import { VistaRapidaPoliza } from '@/features/polizas/components/VistaRapidaPoliza';
import { usePolizas } from '@/features/polizas/hooks';
import { useRecibos } from '@/features/recibos/hooks';
import { FilaSolicitud } from '@/features/titulares/components/FilaSolicitud';
import { RegistrarSolicitudDialog } from '@/features/titulares/components/RegistrarSolicitudDialog';
import { useSolicitudes } from '@/features/titulares/hooks';
import { DialogoContrasenaTemporal } from '@/features/usuarios/components/DialogoContrasenaTemporal';
import {
  useCuentasCliente,
  useDesactivarCuentaCliente,
  useReactivarCuentaCliente,
  useRestablecerContrasenaCliente,
} from '@/features/usuarios/hooks';
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFecha, formatearMoneda, formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { CrearCuentaDialog } from '../components/CrearCuentaDialog';
import { TarjetaPoliza } from '../components/DetalleCliente';
import { FormularioCliente } from '../components/FormularioCliente';
import { useCliente, useCrearNotaCliente, useNotasCliente } from '../hooks';
import { avatarCliente, NOMBRES_IDENTIFICACION, nombreCliente } from '../nombre-cliente';

const CLIENTES = { a: '/clientes', texto: 'Clientes' };

function CifraNoche({
  termino,
  children,
  destacada = false,
}: {
  termino: string;
  children: ReactNode;
  destacada?: boolean;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <dt className="text-caption text-sidebar-muted">{termino}</dt>
      <dd
        className={cn(
          'cifra text-title font-bold riel:text-[22px]',
          destacada && 'text-sidebar-primary',
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/**
 * Resumen de noche (DESIGN.md §Páginas de detalle): la cartera del cliente y lo que debe. El saldo
 * es la cifra que dirige la mirada (HU-15); los pagos por validar se cuentan en su propia tarjeta.
 */
function ResumenCliente({ cliente }: { cliente: ClienteDetalle }) {
  const polizas = usePolizas({ clienteId: cliente.id, pageSize: 50 }, cliente.tienePolizas);
  const lista = polizas.data?.data ?? [];
  const vigentes = lista.filter((poliza) => poliza.estado === 'VIGENTE');
  const enMora = vigentes.filter((poliza) => poliza.enMora).length;
  const primaVigente = aMonto(
    vigentes.reduce((suma, poliza) => suma + aCentavos(poliza.primaTotal), 0),
  );
  const saldoPendiente = aMonto(
    vigentes.reduce((suma, poliza) => suma + aCentavos(poliza.saldo), 0),
  );
  const avatar = avatarCliente(cliente);
  const cargando = cliente.tienePolizas && polizas.isLoading;

  return (
    <section
      data-superficie="noche"
      aria-label="Cartera del cliente"
      className="relative isolate grid animate-panel gap-6 overflow-hidden rounded-xl bg-sidebar p-5 text-sidebar-foreground shadow-noche riel:p-7"
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[image:var(--night-glow)]" />

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-14 shrink-0 place-items-center bg-[image:var(--gold-gradient)] font-heading text-title font-bold text-sidebar-primary-foreground shadow-oro',
            avatar.forma === 'cuadrado' ? 'rounded-md' : 'rounded-full',
          )}
        >
          {avatar.texto}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label text-sidebar-muted">
            Cliente desde{' '}
            <span className="cifra text-sidebar-foreground">
              {formatearSoloFecha(cliente.createdAt)}
            </span>
          </span>
          <EstadoInsignia dominio="cliente" estado={cliente.activo ? 'ACTIVO' : 'DESACTIVADO'} />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(4,minmax(0,max-content))] sm:gap-x-12">
        <CifraNoche termino="Pólizas vigentes">
          {cargando ? (
            <Skeleton className="h-7 w-12 bg-sidebar-accent" />
          ) : (
            <>
              {vigentes.length}
              <span className="text-label font-normal text-sidebar-muted">
                {' '}
                de {polizas.data?.meta.total ?? 0}
              </span>
            </>
          )}
        </CifraNoche>
        <CifraNoche termino="Prima vigente">
          {cargando ? (
            <Skeleton className="h-7 w-24 bg-sidebar-accent" />
          ) : (
            formatearMoneda(primaVigente)
          )}
        </CifraNoche>
        <CifraNoche termino="Saldo pendiente" destacada>
          {cargando ? (
            <Skeleton className="h-7 w-24 bg-sidebar-accent" />
          ) : (
            formatearMoneda(saldoPendiente)
          )}
        </CifraNoche>
        <CifraNoche termino="En mora">
          {cargando ? (
            <Skeleton className="h-7 w-12 bg-sidebar-accent" />
          ) : (
            <span className="inline-flex items-center gap-2">
              {enMora}
              {enMora > 0 ? (
                <TriangleAlert aria-hidden="true" className="size-5 text-estado-error-fondo" />
              ) : null}
            </span>
          )}
        </CifraNoche>
      </dl>
    </section>
  );
}

function Contacto({ cliente }: { cliente: ClienteDetalle }) {
  const filas: { icono: typeof Mail; termino: string; valor: ReactNode }[] = [
    {
      icono: Mail,
      termino: 'Correo',
      valor: (
        <a href={`mailto:${cliente.email}`} className="break-all text-link underline">
          {cliente.email}
        </a>
      ),
    },
    {
      icono: Phone,
      termino: 'Teléfono',
      valor: cliente.telefono ? (
        <a href={`tel:${cliente.telefono}`} className="cifra text-link underline">
          {cliente.telefono}
        </a>
      ) : (
        <span className="font-normal text-muted-foreground">Sin teléfono</span>
      ),
    },
    {
      icono: IdCard,
      termino: NOMBRES_IDENTIFICACION[cliente.tipoIdentificacion],
      valor: <span className="cifra">{cliente.identificacion}</span>,
    },
    {
      icono: CalendarDays,
      termino: 'Registrado',
      valor: <span className="cifra">{formatearSoloFecha(cliente.createdAt)}</span>,
    },
    ...(cliente.direccion
      ? [
          {
            icono: MapPin,
            termino: 'Dirección',
            valor: <span className="break-words">{cliente.direccion}</span>,
          },
        ]
      : []),
    ...(cliente.contactoAlterno
      ? [
          {
            icono: Users,
            termino: 'Contacto alterno',
            valor: <span className="break-words">{cliente.contactoAlterno}</span>,
          },
        ]
      : []),
    ...(cliente.representanteLegal
      ? [
          {
            icono: Briefcase,
            termino: 'Representante legal',
            valor: <span className="break-words">{cliente.representanteLegal}</span>,
          },
        ]
      : []),
  ];
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Contacto</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          {filas.map(({ icono: Icono, termino, valor }) => (
            // El icono va absoluto: el grupo del <dl> solo puede contener dt y dd (axe).
            <div key={termino} className="grid min-w-0 gap-0.5">
              <dt className="relative pl-12 text-caption text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 grid size-9 place-items-center rounded-md bg-secondary"
                >
                  <Icono className="size-4" />
                </span>
                {termino}
              </dt>
              <dd className="min-w-0 pl-12 text-label font-semibold">{valor}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/**
 * HU-05 (D3) y HU-60: la cuenta del portal con su estado y acciones rápidas para el ADMIN.
 */
function CuentaDelCliente({ cliente, esAdmin }: { cliente: ClienteDetalle; esAdmin: boolean }) {
  const cuenta = cliente.cuenta;
  const [accion, setAccion] = useState<'restablecer' | 'desactivar' | 'reactivar' | null>(null);
  const [resultadoContrasena, setResultadoContrasena] = useState<{
    contrasena: string;
    correoEnviado: boolean;
  } | null>(null);

  const consultaCuenta = useCuentasCliente(
    { q: cuenta?.email, page: 1, pageSize: 5 },
    esAdmin && cuenta !== null,
  );
  const cuentaItem = consultaCuenta.data?.data.find((item) => item.clienteId === cliente.id);
  const restablecer = useRestablecerContrasenaCliente();
  const desactivar = useDesactivarCuentaCliente();
  const reactivar = useReactivarCuentaCliente();
  const enCurso = restablecer.isPending || desactivar.isPending || reactivar.isPending;

  function mostrarError(error: unknown) {
    toast.error(error instanceof ApiError ? error.message : 'No fue posible completar la acción');
  }

  function confirmar() {
    if (!accion || !cuentaItem) {
      return;
    }
    if (accion === 'desactivar') {
      desactivar.mutate(cuentaItem.id, {
        onSuccess: () => setAccion(null),
        onError: mostrarError,
      });
    } else if (accion === 'reactivar') {
      reactivar.mutate(cuentaItem.id, {
        onSuccess: () => setAccion(null),
        onError: mostrarError,
      });
    } else {
      restablecer.mutate(cuentaItem.id, {
        onSuccess: (respuesta) => {
          setAccion(null);
          setResultadoContrasena({
            contrasena: respuesta.contrasenaTemporal,
            correoEnviado: respuesta.correoEnviado,
          });
        },
        onError: mostrarError,
      });
    }
  }

  const esDesactivada = cuenta?.estado === 'DESACTIVADA';

  return (
    <>
      <Card className="min-w-0">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Cuenta del portal</CardTitle>
          <EstadoInsignia dominio="cuenta" estado={cuenta?.estado ?? 'SIN_CUENTA'} />
        </CardHeader>
        <CardContent className="grid gap-3">
          {cuenta ? (
            <p className="text-label">
              Correo de acceso: <span className="break-all">{cuenta.email}</span>
            </p>
          ) : (
            <p className="text-muted-foreground">
              Todavía no tiene acceso al portal. Al crear la cuenta, el sistema genera una
              contraseña temporal que el cliente debe cambiar en su primer ingreso.
            </p>
          )}
          {cuenta?.estado === 'PENDIENTE_PRIMER_INGRESO' ? (
            <p className="text-muted-foreground">
              Tiene una contraseña temporal; debe cambiarla antes de usar el portal.
            </p>
          ) : null}
          {!cuenta ? (
            <p className="text-caption text-muted-foreground">
              {esAdmin
                ? 'Cree la cuenta con el botón «Crear cuenta» de arriba.'
                : 'Solo el administrador puede crear la cuenta.'}
            </p>
          ) : null}
          {esAdmin && cuenta && cuentaItem ? (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setAccion('restablecer')}
              >
                <KeyRound aria-hidden="true" />
                Restablecer contraseña
              </Button>
              {esDesactivada ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setAccion('reactivar')}
                >
                  <UserCheck aria-hidden="true" />
                  Reactivar cuenta
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="danger-outline"
                  onClick={() => setAccion('desactivar')}
                >
                  <UserX aria-hidden="true" />
                  Desactivar cuenta
                </Button>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog
        open={accion !== null}
        onOpenChange={(abierto) => {
          if (!abierto && !enCurso) {
            setAccion(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {accion === 'desactivar'
                ? 'Desactivar cuenta de cliente'
                : accion === 'reactivar'
                  ? 'Reactivar cuenta de cliente'
                  : 'Restablecer contraseña'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {accion === 'desactivar'
                ? 'Se cerrarán sus sesiones en el portal y no podrá iniciar sesión hasta reactivarla. Esto no desactiva al cliente ni afecta sus pólizas.'
                : accion === 'reactivar'
                  ? 'El cliente volverá a poder iniciar sesión en el portal con su contraseña actual.'
                  : 'Se generará una contraseña temporal nueva y se cerrarán sus sesiones. La verá una sola vez.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={enCurso}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant={accion === 'desactivar' ? 'danger' : 'primary'}
              onClick={confirmar}
              disabled={enCurso}
            >
              {enCurso
                ? 'Procesando…'
                : accion === 'desactivar'
                  ? 'Desactivar cuenta'
                  : accion === 'reactivar'
                    ? 'Reactivar cuenta'
                    : 'Restablecer'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DialogoContrasenaTemporal
        contrasena={resultadoContrasena?.contrasena ?? null}
        correoEnviado={resultadoContrasena?.correoEnviado}
        alCerrar={() => setResultadoContrasena(null)}
      />
    </>
  );
}

function PolizasDelCliente({ cliente }: { cliente: ClienteDetalle }) {
  const consulta = usePolizas({ clienteId: cliente.id, pageSize: 50 }, cliente.tienePolizas);
  const polizas = consulta.data?.data ?? [];
  const [vista, setVista] = useState<Poliza | null>(null);
  return (
    <>
      <Card className="min-w-0">
        <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
          <CardTitle>Pólizas</CardTitle>
          {consulta.data ? (
            <span className="text-caption text-muted-foreground">
              {consulta.data.meta.total} {consulta.data.meta.total === 1 ? 'póliza' : 'pólizas'}
            </span>
          ) : null}
        </CardHeader>
        <CardContent>
          {!cliente.tienePolizas ? (
            <AvisoVacio descripcion="Cuando se le coloque una póliza aparecerá aquí.">
              Aún no tiene pólizas
            </AvisoVacio>
          ) : consulta.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2" aria-hidden="true">
              <Skeleton className="h-32 rounded-lg" />
              <Skeleton className="h-32 rounded-lg" />
            </div>
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : (
            <ul
              aria-label="Pólizas del cliente"
              className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2"
            >
              {polizas.map((poliza, posicion) => (
                <TarjetaPoliza
                  key={poliza.id}
                  poliza={poliza}
                  posicion={posicion}
                  alAbrir={() => setVista(poliza)}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {vista ? (
        <VistaRapidaPoliza
          poliza={vista}
          abierto
          alCambiarAbierto={(abierto) => !abierto && setVista(null)}
        />
      ) : null}
    </>
  );
}

/** HU-10 (D7): los recibos del cliente, cada uno con su detalle y su versión imprimible. */
function RecibosDelCliente({ cliente }: { cliente: ClienteDetalle }) {
  const consulta = useRecibos({ page: 1, pageSize: 8, clienteId: cliente.id }, false);
  const recibos: ReciboResumen[] = consulta.data?.data ?? [];

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Recibos</CardTitle>
        <Link
          viewTransition
          to="/recibos"
          className="inline-flex min-h-control items-center gap-1.5 text-label font-semibold text-link"
        >
          Ver en Recibos
        </Link>
      </CardHeader>
      <CardContent>
        {consulta.isLoading ? (
          <EsqueletoTabla filas={3} />
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : recibos.length === 0 ? (
          <AvisoVacio descripcion="Cada pago validado emite un recibo verificable.">
            Sin recibos todavía
          </AvisoVacio>
        ) : (
          <ul aria-label="Recibos del cliente" className="m-0 grid list-none gap-0.5 p-0">
            {recibos.map((recibo, indice) => (
              <li
                key={recibo.id}
                style={{ '--i': indice } as CSSProperties}
                className="flex animate-fila escalonado items-center justify-between gap-3 rounded-md px-2 py-2 fila-interactiva"
              >
                <span className="grid min-w-0 gap-0.5">
                  <Link
                    viewTransition
                    to={`/recibos/${recibo.id}`}
                    className="cifra text-label font-semibold text-link underline underline-offset-3 hover:decoration-2"
                  >
                    {recibo.codigo}
                  </Link>
                  <span className="text-caption text-muted-foreground">
                    Emitido el <span className="cifra">{formatearFecha(recibo.creadoEn)}</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <EstadoInsignia dominio="recibo" estado={recibo.estado} />
                  <Button
                    asChild
                    variant="quiet"
                    size="icon"
                    aria-label={`Ver e imprimir el recibo ${recibo.codigo}`}
                  >
                    <Link viewTransition to={`/recibos/${recibo.id}/imprimir`}>
                      <Printer aria-hidden="true" />
                    </Link>
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * HU-53 (D12): las solicitudes de este cliente y el alta desde su ficha. El API no filtra por
 * cliente; el listado es corto y la ficha solo necesita las suyas.
 */
function SolicitudesDelTitular({
  cliente,
  alRegistrar,
}: {
  cliente: ClienteDetalle;
  alRegistrar: () => void;
}) {
  const consulta = useSolicitudes();
  // ponytail: el API no filtra por cliente; el listado es corto y la ficha solo necesita las suyas.
  const solicitudes = (consulta.data?.data ?? []).filter(
    (solicitud) => solicitud.clienteId === cliente.id,
  );

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-md bg-secondary text-foreground"
          >
            <FileText className="size-4" />
          </span>
          Solicitudes del titular
        </CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            viewTransition
            to="/solicitudes-titular"
            className="inline-flex min-h-control items-center text-label font-semibold text-link"
          >
            Ver todas
          </Link>
          <Button type="button" variant="secondary" onClick={alRegistrar}>
            Registrar solicitud
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {consulta.isLoading ? (
          <EsqueletoTabla filas={1} />
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : solicitudes.length === 0 ? (
          <AvisoVacio descripcion="Cuando el cliente pida acceder a sus datos, corregirlos o eliminarlos, la solicitud aparecerá aquí con el plazo para responderla.">
            Sin solicitudes todavía
          </AvisoVacio>
        ) : (
          <ul
            aria-label="Solicitudes del titular"
            className="m-0 list-none divide-y divide-border p-0"
          >
            {solicitudes.map((solicitud) => (
              <FilaSolicitud key={solicitud.id} solicitud={solicitud} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Notas internas de gestión del cliente (`GET/POST /clientes/:id/notas`). */
function NotasDelCliente({ clienteId }: { clienteId: string }) {
  const consulta = useNotasCliente(clienteId);
  const crear = useCrearNotaCliente(clienteId);
  const formulario = useForm<CrearNotaClienteInput>({
    resolver: zodResolver(crearNotaClienteSchema),
    defaultValues: { contenido: '' },
  });
  const contenido = useWatch({ control: formulario.control, name: 'contenido' }) ?? '';
  const errores = formulario.formState.errors;
  const notas = consulta.data ?? [];

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-md bg-secondary text-foreground"
          >
            <MessageSquarePlus className="size-4" />
          </span>
          Notas de gestión
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          className="grid gap-3"
          noValidate
          onSubmit={formulario.handleSubmit((datos) => {
            crear.mutate(datos, {
              onSuccess: () => formulario.reset(),
              onError: (error) => {
                const detalle =
                  error instanceof ApiError
                    ? (error.details as { campo?: string } | undefined)
                    : undefined;
                if (detalle?.campo === 'contenido') {
                  formulario.setError('contenido', {
                    message: error instanceof Error ? error.message : 'Nota inválida',
                  });
                  return;
                }
                toast.error(
                  error instanceof ApiError ? error.message : 'No fue posible guardar la nota',
                );
              },
            });
          })}
        >
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="nota-cliente-contenido">Nueva nota</Label>
              <span className="cifra text-caption text-muted-foreground">
                {contenido.length}/500
              </span>
            </div>
            <Textarea
              id="nota-cliente-contenido"
              rows={2}
              maxLength={500}
              placeholder="Registre acuerdos, horarios preferidos o seguimiento…"
              aria-invalid={errores.contenido ? true : undefined}
              aria-describedby={errores.contenido ? 'nota-cliente-error' : undefined}
              {...formulario.register('contenido')}
            />
            {errores.contenido && (
              <p
                id="nota-cliente-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.contenido.message}
              </p>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={crear.isPending}>
              {crear.isPending ? 'Guardando…' : 'Agregar nota'}
            </Button>
          </div>
        </form>

        {consulta.isLoading ? (
          <EsqueletoTabla filas={2} />
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : notas.length === 0 ? (
          <AvisoVacio descripcion="Las notas ayudan al equipo a recordar acuerdos y preferencias del cliente.">
            Sin notas de gestión
          </AvisoVacio>
        ) : (
          <ul aria-label="Notas de gestión" className="m-0 list-none divide-y divide-border p-0">
            {notas.map((nota) => (
              <li key={nota.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
                <p className="text-label break-words whitespace-pre-wrap">{nota.contenido}</p>
                <p className="text-caption text-muted-foreground">
                  <span>{nota.autorNombre ?? 'Personal'}</span>
                  {' · '}
                  <span className="cifra">{formatearFecha(nota.creadoEn)}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * `/clientes/:id` (ADR-034 y HU-10): la ficha del cliente con su cartera, su cuenta, sus pólizas,
 * sus pagos, sus recibos, sus solicitudes y su contacto.
 */
export function ClienteDetallePage() {
  const { id } = useParams<{ id: string }>();
  const consulta = useCliente(id);
  const cliente = consulta.data;
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');
  const [editando, setEditando] = useState(false);
  const [creandoCuenta, setCreandoCuenta] = useState(false);
  const [registrandoSolicitud, setRegistrandoSolicitud] = useState(false);

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!cliente) {
    return (
      <div className="grid gap-4">
        <Migas anterior={CLIENTES} actual="Cliente" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  const puedeCrearCuenta = esAdmin && cliente.cuenta === null;

  return (
    <div className="grid gap-5">
      {/* Desde 1024 px las migas las pinta la cabecera. */}
      <div className="lg:hidden">
        <Migas anterior={CLIENTES} actual={nombreCliente(cliente)} />
      </div>

      <Encabezado
        titulo={nombreCliente(cliente)}
        icono={UserRound}
        meta={
          <>
            {NOMBRES_IDENTIFICACION[cliente.tipoIdentificacion]}{' '}
            <span className="cifra">{cliente.identificacion}</span> · Cliente desde{' '}
            <span className="cifra">{formatearSoloFecha(cliente.createdAt)}</span>
          </>
        }
      >
        <div>
          <BotonVolver a="/clientes" />
        </div>
        {puedeCrearCuenta ? (
          <Button
            type="button"
            onClick={() => setCreandoCuenta(true)}
            data-testid="boton-crear-cuenta"
          >
            <UserRoundPlus aria-hidden="true" />
            Crear cuenta
          </Button>
        ) : null}
        <Button type="button" variant="secondary" onClick={() => setEditando(true)}>
          <Pencil aria-hidden="true" />
          Editar
        </Button>
        <Button asChild variant="quiet">
          <a href={`mailto:${cliente.email}`}>
            <Mail aria-hidden="true" />
            Escribir
          </a>
        </Button>
        {cliente.telefono ? (
          <Button asChild variant="quiet">
            <a href={`tel:${cliente.telefono}`}>
              <Phone aria-hidden="true" />
              Llamar
            </a>
          </Button>
        ) : null}
      </Encabezado>

      <ResumenCliente cliente={cliente} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <CuentaDelCliente cliente={cliente} esAdmin={esAdmin} />
          <PolizasDelCliente cliente={cliente} />
          <Contacto cliente={cliente} />
          <NotasDelCliente clienteId={cliente.id} />
        </div>
        <div className="grid min-w-0 gap-4">
          <PagosRecientes clienteId={cliente.id} mostrarPoliza />
          <RecibosDelCliente cliente={cliente} />
          <SolicitudesDelTitular
            cliente={cliente}
            alRegistrar={() => setRegistrandoSolicitud(true)}
          />
        </div>
      </div>

      <Dialog open={editando} onOpenChange={setEditando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar cliente</DialogTitle>
            <DialogDescription>
              Actualice los datos de contacto; la identificación solo se modifica si el cliente no
              tiene pólizas.
            </DialogDescription>
          </DialogHeader>
          <FormularioCliente
            key={cliente.id}
            cliente={cliente}
            alGuardar={() => setEditando(false)}
          />
        </DialogContent>
      </Dialog>

      <CrearCuentaDialog
        cliente={cliente}
        abierto={creandoCuenta}
        alCambiarAbierto={setCreandoCuenta}
      />

      <RegistrarSolicitudDialog
        cliente={cliente}
        abierto={registrandoSolicitud}
        alCambiarAbierto={setRegistrandoSolicitud}
      />
    </div>
  );
}
