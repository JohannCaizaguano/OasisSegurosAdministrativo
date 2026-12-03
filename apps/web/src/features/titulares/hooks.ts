import type { CrearSolicitudTitularInput } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';

import { titularesApi } from './api';

export function useSolicitudes() {
  return useQuery({
    queryKey: ['solicitudes-titular'],
    queryFn: () => titularesApi.listar(),
  });
}

/** La vista de la ficha y su lista comparten la misma clave: el alta se ve al volver. */
export function useRegistrarSolicitud() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearSolicitudTitularInput) => titularesApi.crear(datos),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['solicitudes-titular'] });
    },
  });
}

export function useResolverSolicitud() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nota }: { id: string; nota: string }) => titularesApi.resolver(id, { nota }),
    onSuccess: () => {
      // La eliminación anonimiza al cliente y cambia sus pólizas y sus recibos.
      for (const clave of [
        ['solicitudes-titular'],
        ['clientes'],
        ['polizas'],
        ['poliza'],
        ['recibos'],
        ['pagos'],
        ['indicadores'],
      ]) {
        void queryClient.invalidateQueries({ queryKey: clave });
      }
    },
  });
}

function descargar(contenido: Blob, nombre: string) {
  const url = URL.createObjectURL(contenido);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

/** D13: el JSON de la solicitud de acceso resuelta; el nombre viene del `Content-Disposition`. */
export function useDescargarExportacion() {
  return useMutation({
    mutationFn: (id: string) => titularesApi.exportacion(id),
    onSuccess: ({ contenido, nombre }, id) => {
      descargar(contenido, nombre ?? `datos-titular-${id}.json`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'No se pudieron descargar los datos del titular',
      );
    },
  });
}
