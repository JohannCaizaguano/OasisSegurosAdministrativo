import type {
  CrearSolicitudTitularInput,
  ResolverSolicitudTitularInput,
  SolicitudTitular,
} from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';

/** HU-53 (D12 y D13): solicitudes del titular de datos. */
export const titularesApi = {
  listar: () => api.get<{ data: SolicitudTitular[] }>('/solicitudes-titular'),
  crear: (datos: CrearSolicitudTitularInput) =>
    api.post<SolicitudTitular>('/solicitudes-titular', datos),
  resolver: (id: string, datos: ResolverSolicitudTitularInput) =>
    api.post<SolicitudTitular>(`/solicitudes-titular/${id}/resolver`, datos),
  exportacion: (id: string) => apiBlob(`/solicitudes-titular/${id}/exportacion`),
};
