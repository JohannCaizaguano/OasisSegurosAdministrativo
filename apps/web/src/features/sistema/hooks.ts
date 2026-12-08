import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';

import { sistemaApi } from './api';

export function useEstadoSistema() {
  return useQuery({
    queryKey: ['sistema'],
    queryFn: sistemaApi.estado,
    refetchInterval: 30_000,
  });
}

export function useEjecutarTareaSistema() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nombre: string) => sistemaApi.ejecutarTarea(nombre),
    onSuccess: (_resultado, nombre) => {
      toast.success(`Tarea ${nombre} solicitada`, {
        description: 'El worker la ejecutará en el próximo ciclo.',
      });
      void queryClient.invalidateQueries({ queryKey: ['sistema'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No se pudo ejecutar la tarea');
    },
  });
}
