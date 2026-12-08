import type {
  CrearGestionCobranzaInput,
  FilaCartera,
  GestionCobranza,
  OrdenCartera,
  RespuestaPaginada,
  VistaCartera,
} from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface FiltrosCartera {
  page: number;
  pageSize: number;
  vista: VistaCartera;
  orden?: OrdenCartera;
  clienteId?: string;
  aseguradoraId?: string;
  desde?: string;
  hasta?: string;
}

export type FiltrosExportarCartera = Omit<FiltrosCartera, 'page' | 'pageSize'>;

export const carteraApi = {
  listar: (filtros: FiltrosCartera) =>
    api.get<RespuestaPaginada<FilaCartera>>(`/cuotas${construirQuery({ ...filtros })}`),
  exportarCsv: (filtros: FiltrosExportarCartera) =>
    apiBlob(`/cuotas/exportar${construirQuery({ ...filtros })}`),
  listarGestiones: (cuotaId: string) => api.get<GestionCobranza[]>(`/cuotas/${cuotaId}/gestiones`),
  crearGestion: (cuotaId: string, datos: CrearGestionCobranzaInput) =>
    api.post<GestionCobranza>(`/cuotas/${cuotaId}/gestiones`, datos),
};
