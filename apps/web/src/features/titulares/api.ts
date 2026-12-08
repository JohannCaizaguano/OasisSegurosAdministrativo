import type {
  CrearSolicitudTitularInput,
  EstadoSolicitudTitular,
  ResolverSolicitudTitularInput,
  RespuestaPaginada,
  SolicitudTitular,
  TipoSolicitudTitular,
} from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface FiltrosSolicitudes {
  page?: number;
  pageSize?: number;
  tipo?: TipoSolicitudTitular;
  estado?: EstadoSolicitudTitular;
  q?: string;
}

/** HU-53 (D12 y D13): solicitudes del titular de datos. */
export const titularesApi = {
  listar: (filtros: FiltrosSolicitudes = {}) =>
    api.get<RespuestaPaginada<SolicitudTitular>>(
      `/solicitudes-titular${construirQuery({ page: 1, pageSize: 20, ...filtros })}`,
    ),
  crear: (datos: CrearSolicitudTitularInput) =>
    api.post<SolicitudTitular>('/solicitudes-titular', datos),
  resolver: (id: string, datos: ResolverSolicitudTitularInput) =>
    api.post<SolicitudTitular>(`/solicitudes-titular/${id}/resolver`, datos),
  exportacion: (id: string) => apiBlob(`/solicitudes-titular/${id}/exportacion`),
};
