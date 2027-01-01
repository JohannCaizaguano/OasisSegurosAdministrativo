import type {
  ActualizarPolizaInput,
  CambiarEstadoPolizaInput,
  CrearPolizaInput,
  DefinirPlanCuotasInput,
  RenovarPolizaInput,
  ReprogramarCuotasInput,
} from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { polizasApi, type FiltrosPolizas } from './api';

export function usePolizas(filtros: FiltrosPolizas = {}, habilitada = true) {
  return useQuery({
    queryKey: ['polizas', filtros],
    queryFn: () => polizasApi.listar(filtros),
    enabled: habilitada,
    placeholderData: (anterior) => anterior,
  });
}

export function useCatalogoAseguradoras() {
  return useQuery({
    queryKey: ['aseguradoras', 'catalogo'],
    queryFn: () => polizasApi.aseguradoras(),
  });
}

export function useRamos() {
  return useQuery({ queryKey: ['ramos'], queryFn: () => polizasApi.ramos() });
}

function invalidarPolizas(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['polizas'] });
}

export function useCrearPoliza() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearPolizaInput) => polizasApi.crear(datos),
    onSuccess: () => {
      toast.success('Póliza registrada');
      invalidarPolizas(queryClient);
    },
  });
}

export function useEditarPoliza() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarPolizaInput }) =>
      polizasApi.actualizar(id, datos),
    onSuccess: () => {
      toast.success('Póliza actualizada');
      invalidarPolizas(queryClient);
    },
  });
}

export function useCambiarEstadoPoliza() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: CambiarEstadoPolizaInput }) =>
      polizasApi.cambiarEstado(id, datos),
    onSuccess: (_poliza, variables) => {
      toast.success(
        variables.datos.estado === 'CANCELADA' ? 'Póliza cancelada' : 'Póliza marcada como vencida',
      );
      invalidarPolizas(queryClient);
    },
  });
}

/** HU-68: crea una póliza renovada encadenada a la anterior y refresca las listas. */
export function useRenovarPoliza() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: RenovarPolizaInput }) =>
      polizasApi.renovar(id, datos),
    onSuccess: () => {
      toast.success('Póliza renovada');
      invalidarPolizas(queryClient);
    },
  });
}

export function usePoliza(id: string | undefined) {
  return useQuery({
    queryKey: ['polizas', 'detalle', id],
    queryFn: () => polizasApi.obtener(id as string),
    enabled: !!id,
  });
}

export function useCuotas(polizaId: string | undefined) {
  return useQuery({
    queryKey: ['polizas', polizaId, 'cuotas'],
    queryFn: () => polizasApi.cuotas(polizaId ?? ''),
    enabled: polizaId !== undefined,
  });
}

export function useExportarPolizasCsv() {
  return useMutation({
    mutationFn: (filtros: Omit<FiltrosPolizas, 'page' | 'pageSize'>) =>
      polizasApi.exportarCsv(filtros),
    onSuccess: ({ contenido, nombre }) => {
      descargarBlob(contenido, nombre ?? 'polizas.csv');
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible exportar las pólizas',
      );
    },
  });
}

export function useDefinirCuotas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: DefinirPlanCuotasInput }) =>
      polizasApi.definirCuotas(id, datos),
    onSuccess: () => {
      toast.success('Plan de cuotas guardado');
      invalidarPolizas(queryClient);
    },
  });
}

export function useReprogramarCuotas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ReprogramarCuotasInput }) =>
      polizasApi.reprogramarCuotas(id, datos),
    onSuccess: () => {
      toast.success('Cuotas reprogramadas');
      invalidarPolizas(queryClient);
    },
  });
}

export function useDocumentosPoliza(polizaId: string | undefined, habilitada = true) {
  return useQuery({
    queryKey: ['polizas', polizaId, 'documentos'],
    queryFn: () => polizasApi.documentos(polizaId as string),
    enabled: !!polizaId && habilitada,
  });
}

export function useSubirDocumentoPoliza(polizaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (archivo: File) => polizasApi.subirDocumento(polizaId, archivo),
    onSuccess: () => {
      toast.success('Documento adjuntado');
      void queryClient.invalidateQueries({ queryKey: ['polizas', polizaId, 'documentos'] });
    },
  });
}

export function useDesactivarDocumentoPoliza(polizaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (docId: string) => polizasApi.desactivarDocumento(polizaId, docId),
    onSuccess: () => {
      toast.success('Documento desactivado');
      void queryClient.invalidateQueries({ queryKey: ['polizas', polizaId, 'documentos'] });
    },
  });
}
