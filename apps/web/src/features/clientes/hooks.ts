import type { ActualizarClienteInput, Cliente, CrearClienteInput } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { usePolizas } from '@/features/polizas/hooks';

import { clientesApi, type FiltrosClientes } from './api';

/** `habilitado` en false deja la consulta lista pero sin salir a la red (combobox sin abrir). */
export function useClientes(filtros: FiltrosClientes = {}, habilitado = true) {
  return useQuery({
    queryKey: ['clientes', filtros],
    queryFn: () => clientesApi.listar(filtros),
    enabled: habilitado,
  });
}

/** Etiqueta de un cliente ya elegido fuera del combobox (p. ej. un filtro de la URL). */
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
