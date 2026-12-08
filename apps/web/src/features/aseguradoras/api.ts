import type {
  ActualizarAseguradoraInput,
  Aseguradora,
  AseguradoraDetalle,
  CrearAseguradoraInput,
  RespuestaPaginada,
} from '@oasis/shared';

import { api } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export const aseguradorasApi = {
  listar: (q: string, page = 1, pageSize = 20, incluirInactivas = false) =>
    api.get<RespuestaPaginada<Aseguradora>>(
      `/aseguradoras${construirQuery({
        page,
        pageSize,
        q: q || undefined,
        incluirInactivas: incluirInactivas ? true : undefined,
      })}`,
    ),
  obtener: (id: string) => api.get<AseguradoraDetalle>(`/aseguradoras/${id}`),
  crear: (datos: CrearAseguradoraInput) => api.post<Aseguradora>('/aseguradoras', datos),
  actualizar: (id: string, datos: ActualizarAseguradoraInput) =>
    api.patch<Aseguradora>(`/aseguradoras/${id}`, datos),
  desactivar: (id: string) => api.post<Aseguradora>(`/aseguradoras/${id}/desactivar`),
  reactivar: (id: string) => api.post<Aseguradora>(`/aseguradoras/${id}/reactivar`),
};
