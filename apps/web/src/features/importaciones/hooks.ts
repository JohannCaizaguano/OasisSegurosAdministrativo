import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { importacionesApi } from './api';

export function useVistaPreviaImportacion() {
  return useMutation({
    mutationFn: importacionesApi.vistaPrevia,
  });
}

/** La importación cambia las listas y las cifras del inicio, que se vuelven a pedir al confirmar. */
export function useConfirmarImportacion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importacionesApi.confirmar,
    onSuccess: () => {
      for (const clave of [['clientes'], ['polizas'], ['indicadores']]) {
        void queryClient.invalidateQueries({ queryKey: clave });
      }
    },
  });
}

/** El nombre sale de `Content-Disposition`; si falta, uno propio del formato. */
function descargar(contenido: Blob, nombre: string) {
  const url = URL.createObjectURL(contenido);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

export function useDescargarPlantilla() {
  return useMutation({
    mutationFn: importacionesApi.plantilla,
    onSuccess: ({ contenido, nombre }, { tipo, formato }) => {
      descargar(contenido, nombre ?? `plantilla-${tipo.toLowerCase()}.${formato}`);
    },
    onError: () => toast.error('No se pudo descargar la plantilla. Intente de nuevo.'),
  });
}
