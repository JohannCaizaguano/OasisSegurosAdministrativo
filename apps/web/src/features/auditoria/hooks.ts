import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { auditoriaApi, type FiltrosBitacora } from './api';

export function useBitacora(filtros: FiltrosBitacora) {
  return useQuery({
    queryKey: ['bitacora', filtros],
    queryFn: () => auditoriaApi.listar(filtros),
    placeholderData: (anterior) => anterior,
  });
}

export function useDescargarBitacora() {
  return useMutation({
    mutationFn: (filtros: Omit<FiltrosBitacora, 'page' | 'pageSize'>) =>
      auditoriaApi.exportar(filtros),
    onSuccess: ({ contenido, nombre }) => {
      descargarBlob(contenido, nombre ?? 'bitacora.csv');
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No se pudo exportar la bitácora');
    },
  });
}

export function useUsuariosParaFiltro() {
  return useQuery({
    queryKey: ['usuarios', 'filtro-bitacora'],
    queryFn: () => auditoriaApi.listarUsuarios(),
    staleTime: 5 * 60_000,
  });
}
