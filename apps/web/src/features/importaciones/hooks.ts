import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { importacionesApi } from './api';

export function useVistaPreviaImportacion() {
  return useMutation({
    mutationFn: importacionesApi.vistaPrevia,
  });
}

export function useImportaciones(pagina: number) {
  return useQuery({
    queryKey: ['importaciones', pagina],
    queryFn: () => importacionesApi.listar(pagina),
    placeholderData: (anterior) => anterior,
  });
}

export function useDescargarErroresImportacion() {
  return useMutation({
    mutationFn: (importacion: { id: string; nombreArchivo: string }) =>
      importacionesApi.erroresCsv(importacion.id),
    onSuccess: ({ contenido, nombre }, importacion) => {
      descargarBlob(contenido, nombre ?? `errores-${importacion.nombreArchivo}.csv`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No se pudo descargar el reporte de errores',
      );
    },
  });
}

/** La importación cambia las listas y las cifras del inicio, que se vuelven a pedir al confirmar. */
export function useConfirmarImportacion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importacionesApi.confirmar,
    onSuccess: () => {
      for (const clave of [
        ['importaciones'],
        ['clientes'],
        ['polizas'],
        ['pagos'],
        ['indicadores'],
      ]) {
        void queryClient.invalidateQueries({ queryKey: clave });
      }
    },
  });
}

/** HU-50: valida todos los pagos REGISTRADO de una carga de pagos de aseguradora. */
export function useValidarPagosDeCarga() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (importacionId: string) => importacionesApi.validarPagosDeCarga(importacionId),
    onSuccess: () => {
      for (const clave of [
        ['importaciones'],
        ['pagos'],
        ['recibos'],
        ['polizas'],
        ['indicadores'],
      ]) {
        void queryClient.invalidateQueries({ queryKey: clave });
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No se pudieron validar los pagos de la carga',
      );
    },
  });
}

export function useDescargarPlantilla() {
  return useMutation({
    mutationFn: importacionesApi.plantilla,
    onSuccess: ({ contenido, nombre }, { tipo, formato }) => {
      descargarBlob(contenido, nombre ?? `plantilla-${tipo.toLowerCase()}.${formato}`);
    },
    onError: () => toast.error('No se pudo descargar la plantilla. Intente de nuevo.'),
  });
}
