import type { CarteraVencidaQuery, ConciliacionAseguradoraQuery } from '@oasis/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { reportesApi, type FormatoReporte } from './api';

export function useConciliacionAseguradora(filtros: ConciliacionAseguradoraQuery | null) {
  return useQuery({
    queryKey: ['reportes', 'conciliacion', filtros],
    queryFn: () => reportesApi.conciliacion(filtros as ConciliacionAseguradoraQuery),
    enabled: filtros !== null,
  });
}

export function useDescargarConciliacion() {
  return useMutation({
    mutationFn: (filtros: ConciliacionAseguradoraQuery & { formato: FormatoReporte }) =>
      reportesApi.descargarConciliacion(filtros),
    onSuccess: ({ contenido, nombre }, { formato }) => {
      descargarBlob(contenido, nombre ?? `conciliacion.${formato}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible descargar la conciliación',
      );
    },
  });
}

export function useCarteraVencida(filtros: CarteraVencidaQuery, habilitado: boolean) {
  return useQuery({
    queryKey: ['reportes', 'cartera-vencida', filtros],
    queryFn: () => reportesApi.carteraVencida(filtros),
    enabled: habilitado,
  });
}

export function useDescargarCarteraVencida() {
  return useMutation({
    mutationFn: (filtros: CarteraVencidaQuery & { formato: FormatoReporte }) =>
      reportesApi.descargarCarteraVencida(filtros),
    onSuccess: ({ contenido, nombre }, { formato }) => {
      descargarBlob(contenido, nombre ?? `cartera-vencida.${formato}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible descargar la cartera vencida',
      );
    },
  });
}
