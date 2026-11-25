import type { Cliente, FiltroEstadoCliente } from '@oasis/shared';
import { FILTROS_ESTADO_CLIENTE } from '@oasis/shared';
import { MoreHorizontal, Plus } from 'lucide-react';
import { useState } from 'react';

import { CampoBusqueda } from '@/components/CampoBusqueda';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { FranjaCifras } from '@/components/FranjaCifras';
import { ListaDatos, type ColumnaLista, type FilaLista } from '@/components/ListaDatos';
import { Paginacion } from '@/components/Paginacion';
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
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
import { formatearFecha } from '@/lib/format';
import { useDebounce } from '@/lib/use-debounce';

import { FormularioCliente } from '../components/FormularioCliente';
import { avatarCliente, nombreCliente } from '../nombre-cliente';
import { useClientes, useDesactivarCliente, useReactivarCliente } from '../hooks';

const ETIQUETAS_ESTADO: Record<FiltroEstadoCliente, string> = {
  ACTIVOS: 'Activos',
  INACTIVOS: 'Desactivados',
  TODOS: 'Todos',
};

const COLUMNAS: ColumnaLista[] = [
  { clave: 'correo', encabezado: 'Correo', oculta: 'medio' },
  { clave: 'telefono', encabezado: 'Teléfono', oculta: 'medio' },
  { clave: 'estado', encabezado: 'Estado' },
  { clave: 'registrado', encabezado: 'Registrado', oculta: 'angosta' },
  { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
];

type AccionConfirmada = 'desactivar' | 'reactivar';

const CONFIRMACIONES: Record<
  AccionConfirmada,
  { titulo: string; descripcion: string; boton: string }
> = {
  desactivar: {
    titulo: 'Desactivar cliente',
    descripcion:
      'No se elimina nada: su historial de pólizas y pagos se conserva. Dejará de aparecer al registrar nuevas pólizas.',
    boton: 'Desactivar',
  },
  reactivar: {
    titulo: 'Reactivar cliente',
    descripcion: 'Volverá a estar disponible al registrar nuevas pólizas.',
    boton: 'Reactivar',
  },
};

export function ClientesPage() {
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState<FiltroEstadoCliente>('ACTIVOS');
  const [pagina, setPagina] = useState(1);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState<Cliente | null>(null);
  const [confirmacion, setConfirmacion] = useState<{
    cliente: Cliente;
    accion: AccionConfirmada;
  } | null>(null);

  const qDiferida = useDebounce(q);
  const consulta = useClientes({
    q: qDiferida || undefined,
    estado,
    page: pagina,
    pageSize: 8,
  });
  const totales = useClientes({ q: qDiferida || undefined, estado: 'TODOS', pageSize: 1 });
  const activos = useClientes({ q: qDiferida || undefined, estado: 'ACTIVOS', pageSize: 1 });
  const inactivos = useClientes({ q: qDiferida || undefined, estado: 'INACTIVOS', pageSize: 1 });
  const desactivar = useDesactivarCliente();
  const reactivar = useReactivarCliente();

  const clientes = consulta.data?.data ?? [];
  const meta = consulta.data?.meta;
  const confirmacionActual = confirmacion ? CONFIRMACIONES[confirmacion.accion] : null;
  const hayFiltros = q !== '' || estado !== 'TODOS';

  const filas: FilaLista[] = clientes.map((cliente) => ({
    id: cliente.id,
    identidad: {
      titulo: nombreCliente(cliente),
      apoyo: cliente.identificacion,
      avatar: avatarCliente(cliente),
    },
    celdas: [
      cliente.email,
      cliente.telefono ?? '—',
      <EstadoInsignia dominio="cliente" estado={cliente.activo ? 'ACTIVO' : 'DESACTIVADO'} />,
      formatearFecha(cliente.createdAt),
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="quiet"
            size="icon"
            aria-label={`Acciones de ${nombreCliente(cliente)}`}
            data-testid={`menu-cliente-${cliente.id}`}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => abrirFormulario(cliente)}>Editar</DropdownMenuItem>
          {cliente.activo ? (
            <DropdownMenuItem onSelect={() => setConfirmacion({ cliente, accion: 'desactivar' })}>
              Desactivar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setConfirmacion({ cliente, accion: 'reactivar' })}>
              Reactivar
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>,
    ],
  }));

  function abrirFormulario(cliente: Cliente | null) {
    setEnEdicion(cliente);
    setFormularioAbierto(true);
  }

  function cambiarCifra(clave: string | null) {
    const siguiente = clave ?? 'TODOS';
    setEstado(FILTROS_ESTADO_CLIENTE.find((valor) => valor === siguiente) ?? 'TODOS');
    setPagina(1);
  }

  function limpiarFiltros() {
    setQ('');
    setEstado('TODOS');
    setPagina(1);
  }

  function confirmar() {
    if (!confirmacion) {
      return;
    }
    const { cliente, accion } = confirmacion;
    if (accion === 'desactivar') {
      desactivar.mutate(cliente.id);
    } else {
      reactivar.mutate(cliente.id);
    }
    setConfirmacion(null);
  }

  const tituloVacio = q
    ? 'No hay clientes que coincidan con la búsqueda'
    : estado === 'ACTIVOS'
      ? 'Sin clientes activos'
      : estado === 'INACTIVOS'
        ? 'Sin clientes desactivados'
        : 'Sin clientes registrados';

  return (
    <div className="grid gap-5">
      <Encabezado titulo="Clientes" descripcion="Cartera de asegurados registrados en el bróker.">
        <Button data-testid="boton-nuevo-cliente" onClick={() => abrirFormulario(null)}>
          <Plus aria-hidden="true" />
          Nuevo cliente
        </Button>
      </Encabezado>

      <FranjaCifras
        cifras={[
          { clave: 'TODOS', etiqueta: 'Total', valor: totales.data?.meta.total ?? 0 },
          { clave: 'ACTIVOS', etiqueta: 'Activos', valor: activos.data?.meta.total ?? 0 },
          { clave: 'INACTIVOS', etiqueta: 'Inactivos', valor: inactivos.data?.meta.total ?? 0 },
        ]}
        activa={estado}
        alCambiar={cambiarCifra}
      />

      <Card className="min-w-0">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-end gap-3">
            <p className="mr-auto text-label font-semibold" data-testid="conteo-clientes">
              {meta ? `${meta.total} clientes` : 'Clientes'}
            </p>
            <CampoBusqueda
              aria-label="Buscar clientes"
              placeholder="Buscar por nombre o identificación"
              value={q}
              onChange={(evento) => {
                setQ(evento.target.value);
                setPagina(1);
              }}
              claseCampo="h-10"
              className="sm:w-64"
            />
            <div className="grid w-full gap-1.5 sm:w-44">
              <Label htmlFor="filtro-estado-clientes">Estado</Label>
              <Select
                value={estado}
                onValueChange={(valor) => {
                  cambiarCifra(valor);
                }}
              >
                <SelectTrigger id="filtro-estado-clientes">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FILTROS_ESTADO_CLIENTE.map((valor) => (
                    <SelectItem key={valor} value={valor}>
                      {ETIQUETAS_ESTADO[valor]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {consulta.isLoading ? (
            <EsqueletoTabla filas={4} />
          ) : consulta.error ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : filas.length > 0 ? (
            <ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Clientes" />
          ) : (
            <AvisoVacio
              descripcion={
                hayFiltros
                  ? 'Ajuste la búsqueda o quite el filtro para ver toda la cartera.'
                  : undefined
              }
              accion={
                hayFiltros ? (
                  <Button type="button" variant="quiet" size="sm" onClick={limpiarFiltros}>
                    Quitar filtro
                  </Button>
                ) : undefined
              }
            >
              {tituloVacio}
            </AvisoVacio>
          )}
        </CardContent>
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
            setEnEdicion(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{enEdicion ? 'Editar cliente' : 'Nuevo cliente'}</DialogTitle>
            <DialogDescription>
              {enEdicion
                ? 'Actualice los datos de contacto; la identificación solo se modifica si el cliente no tiene pólizas.'
                : 'Los datos personales nunca salen del sistema: el recibo verificable no los incluye.'}
            </DialogDescription>
          </DialogHeader>
          <FormularioCliente
            key={enEdicion?.id ?? 'nuevo'}
            cliente={enEdicion ?? undefined}
            alGuardar={() => {
              setFormularioAbierto(false);
              setEnEdicion(null);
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
              {confirmacion ? ` Cliente: ${nombreCliente(confirmacion.cliente)}.` : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmar}
              disabled={desactivar.isPending || reactivar.isPending}
              data-testid="confirmar-accion-cliente"
            >
              {confirmacionActual?.boton}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
