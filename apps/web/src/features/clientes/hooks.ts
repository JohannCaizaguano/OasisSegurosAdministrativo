import type {
  ActualizarClienteInput,
  Cliente,
  CrearClienteInput,
  CrearCuentaClienteInput,
  CrearNotaClienteInput,
} from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { usePolizas } from '@/features/polizas/hooks';
import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { clientesApi, type FiltrosClientes } from './api';

/** `habilitado` en false deja la consulta lista pero sin salir a la red (combobox sin abrir). */
export function useClientes(filtros: FiltrosClientes = {}, habilitado = true) {
  return useQuery({
    queryKey: ['clientes', filtros],
    queryFn: () => clientesApi.listar(filtros),
    enabled: habilitado,
  });
}

/**
"
        " * El cliente con su cuenta (D7): la ficha, y la etiqueta de un cliente ya elegido fuera del
"
        " * combobox (p. ej. un filtro de la URL).
"
        " */
export function useCliente(id: string | undefined) {
  return useQuery({
    queryKey: ['clientes', 'detalle', id],
    queryFn: () => clientesApi.obtener(id as string),
    enabled: !!id,
  });
}

export function useCrearCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearClienteInput) => clientesApi.crear(datos),
    onSuccess: () => {
      toast.success('Cliente creado');
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useActualizarCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarClienteInput }) =>
      clientesApi.actualizar(id, datos),
    onSuccess: () => {
      toast.success('Cliente actualizado');
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useDesactivarCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => clientesApi.desactivar(id),
    onSuccess: () => {
      toast.success('Cliente desactivado');
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

/** HU-05 (D1): crea la cuenta del cliente y devuelve la contraseña temporal una sola vez. */
export function useCrearCuentaCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: CrearCuentaClienteInput }) =>
      clientesApi.crearCuenta(id, datos),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useExportarClientesCsv() {
  return useMutation({
    mutationFn: (filtros: Omit<FiltrosClientes, 'page' | 'pageSize'>) =>
      clientesApi.exportarCsv(filtros),
    onSuccess: ({ contenido, nombre }) => {
      descargarBlob(contenido, nombre ?? 'clientes.csv');
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible exportar los clientes',
      );
    },
  });
}

export function useReactivarCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => clientesApi.reactivar(id),
    onSuccess: () => {
      toast.success('Cliente reactivado');
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

/**
 * Pólizas del cliente para su fila (ramos apilados) y su detalle: la misma clave de consulta, así
 * que desplegar no vuelve a la red. Un cliente sin pólizas no consulta.
 * ponytail: una consulta por fila visible (8 por página); si la cartera crece, `GET /clientes`
 * debería traer los ramos y el conteo de pólizas de cada cliente.
 */
export function usePolizasDelCliente(cliente: Cliente) {
  return usePolizas({ clienteId: cliente.id, pageSize: 20 }, cliente.tienePolizas);
}

export function useNotasCliente(id: string | undefined) {
  return useQuery({
    queryKey: ['clientes', 'notas', id],
    queryFn: () => clientesApi.listarNotas(id as string),
    enabled: !!id,
  });
}

export function useCrearNotaCliente(clienteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearNotaClienteInput) => clientesApi.crearNota(clienteId, datos),
    onSuccess: () => {
      toast.success('Nota agregada');
      void queryClient.invalidateQueries({ queryKey: ['clientes', 'notas', clienteId] });
    },
  });
}
