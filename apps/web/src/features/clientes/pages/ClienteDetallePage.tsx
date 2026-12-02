import { aCentavos, aMonto, type Cliente, type Poliza } from '@oasis/shared';
import { CalendarDays, IdCard, Mail, Pencil, Phone, TriangleAlert, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Migas } from '@/components/layout/Migas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { PagosRecientes } from '@/features/pagos/components/PagosRecientes';
import { usePagos } from '@/features/pagos/hooks';
import { VistaRapidaPoliza } from '@/features/polizas/components/VistaRapidaPoliza';
import { usePolizas } from '@/features/polizas/hooks';
import { formatearMoneda, formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { TarjetaPoliza } from '../components/DetalleCliente';
import { FormularioCliente } from '../components/FormularioCliente';
import { useCliente } from '../hooks';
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

/** Resumen de noche (DESIGN.md §Páginas de detalle): la cartera del cliente, en cuatro cifras. */
function ResumenCliente({ cliente }: { cliente: Cliente }) {
  const polizas = usePolizas({ clienteId: cliente.id, pageSize: 50 }, cliente.tienePolizas);
  const porValidar = usePagos({
    page: 1,
    pageSize: 1,
    clienteId: cliente.id,
    estado: 'REGISTRADO',
  });
  const lista = polizas.data?.data ?? [];
  const vigentes = lista.filter((poliza) => poliza.estado === 'VIGENTE');
  const enMora = vigentes.filter((poliza) => poliza.enMora).length;
  const primaVigente = aMonto(
    vigentes.reduce((suma, poliza) => suma + aCentavos(poliza.primaTotal), 0),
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
        <CifraNoche termino="Prima vigente" destacada>
          {cargando ? (
            <Skeleton className="h-7 w-24 bg-sidebar-accent" />
          ) : (
            formatearMoneda(primaVigente)
          )}
        </CifraNoche>
        <CifraNoche termino="Pagos por validar">
          {porValidar.data ? porValidar.data.meta.total : '—'}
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

function Contacto({ cliente }: { cliente: Cliente }) {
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
  ];
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Contacto</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          {filas.map(({ icono: Icono, termino, valor }) => (
            <div key={termino} className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary"
              >
                <Icono className="size-4" />
              </span>
              <div className="grid min-w-0 gap-0.5">
                <dt className="text-caption text-muted-foreground">{termino}</dt>
                <dd className="text-label font-semibold">{valor}</dd>
              </div>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function PolizasDelCliente({ cliente }: { cliente: Cliente }) {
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

/** `/clientes/:id` (ADR-034): ficha del cliente con su cartera, sus pólizas, sus pagos y su contacto. */
export function ClienteDetallePage() {
  const { id } = useParams<{ id: string }>();
  const consulta = useCliente(id);
  const cliente = consulta.data;
  const [editando, setEditando] = useState(false);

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
          <PolizasDelCliente cliente={cliente} />
          <Contacto cliente={cliente} />
        </div>
        <PagosRecientes clienteId={cliente.id} mostrarPoliza />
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
    </div>
  );
}
