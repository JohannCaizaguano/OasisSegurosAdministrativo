import type { CrearGestionCobranzaInput } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { carteraApi, type FiltrosCartera, type FiltrosExportarCartera } from './api';

export function useCartera(filtros: FiltrosCartera) {
  return useQuery({
    queryKey: ['cartera', filtros],
    queryFn: () => carteraApi.listar(filtros),
    placeholderData: (anterior) => anterior,
  });
}

export function useExportarCarteraCsv() {
  return useMutation({
    mutationFn: (filtros: FiltrosExportarCartera) => carteraApi.exportarCsv(filtros),
    onSuccess: ({ contenido, nombre }) => {
      descargarBlob(contenido, nombre ?? 'cartera.csv');
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No fue posible exportar la cartera');
    },
  });
}

export function useGestionesCobranza(cuotaId: string | undefined) {
  return useQuery({
    queryKey: ['cartera', 'gestiones', cuotaId],
    queryFn: () => carteraApi.listarGestiones(cuotaId as string),
    enabled: !!cuotaId,
  });
}

export function useCrearGestionCobranza(cuotaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearGestionCobranzaInput) => carteraApi.crearGestion(cuotaId, datos),
    onSuccess: () => {
      toast.success('Gestión de cobranza registrada');
      void queryClient.invalidateQueries({ queryKey: ['cartera', 'gestiones', cuotaId] });
      void queryClient.invalidateQueries({ queryKey: ['cartera'] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible registrar la gestión',
      );
    },
  });
}
