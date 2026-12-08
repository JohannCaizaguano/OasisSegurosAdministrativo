import type { ActualizarAseguradoraInput, CrearAseguradoraInput } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';

import { aseguradorasApi } from './api';

export function useAseguradoras(q: string, pagina: number, incluirInactivas = false) {
  return useQuery({
    queryKey: ['aseguradoras', q, pagina, incluirInactivas],
    queryFn: () =>
      incluirInactivas
        ? aseguradorasApi.listar(q, pagina, 8, true)
        : aseguradorasApi.listar(q, pagina, 8),
  });
}

export function useAseguradora(id: string | undefined) {
  return useQuery({
    queryKey: ['aseguradoras', 'detalle', id],
    queryFn: () => aseguradorasApi.obtener(id as string),
    enabled: !!id,
  });
}

export function useCrearAseguradora() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearAseguradoraInput) => aseguradorasApi.crear(datos),
    onSuccess: () => {
      toast.success('Aseguradora creada');
      void queryClient.invalidateQueries({ queryKey: ['aseguradoras'] });
    },
  });
}

export function useEditarAseguradora() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarAseguradoraInput }) =>
      aseguradorasApi.actualizar(id, datos),
    onSuccess: () => {
      toast.success('Aseguradora actualizada');
      void queryClient.invalidateQueries({ queryKey: ['aseguradoras'] });
    },
  });
}

export function useDesactivarAseguradora() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => aseguradorasApi.desactivar(id),
    onSuccess: () => {
      toast.success('Aseguradora desactivada');
      void queryClient.invalidateQueries({ queryKey: ['aseguradoras'] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible desactivar la aseguradora',
      );
    },
  });
}

export function useReactivarAseguradora() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => aseguradorasApi.reactivar(id),
    onSuccess: () => {
      toast.success('Aseguradora reactivada');
      void queryClient.invalidateQueries({ queryKey: ['aseguradoras'] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible reactivar la aseguradora',
      );
    },
  });
}
