import type {
  ActualizarPolizaInput,
  Aseguradora,
  CambiarEstadoPolizaInput,
  CrearPolizaInput,
  Cuota,
  DefinirPlanCuotasInput,
  DocumentoPoliza,
  EstadoPoliza,
  OrdenPoliza,
  Poliza,
  Ramo,
  RenovarPolizaInput,
  ReprogramarCuotasInput,
  RespuestaPaginada,
} from '@oasis/shared';

import { api, apiBlob, apiFetch } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface FiltrosPolizas {
  q?: string;
  clienteId?: string;
  aseguradoraId?: string;
  /** HU-30: la cifra «Por ramo» abre las pólizas de ese ramo. */
  ramoId?: string;
  estado?: EstadoPoliza;
  venceEnDias?: 30 | 60;
  venceDesde?: string;
  venceHasta?: string;
  orden?: OrdenPoliza;
  page?: number;
  pageSize?: number;
}

export const polizasApi = {
  listar: (filtros: FiltrosPolizas = {}) =>
    api.get<RespuestaPaginada<Poliza>>(
      `/polizas${construirQuery({ page: 1, pageSize: 20, ...filtros })}`,
    ),
  obtener: (id: string) => api.get<Poliza>(`/polizas/${id}`),
  crear: (datos: CrearPolizaInput) => api.post<Poliza>('/polizas', datos),
  actualizar: (id: string, datos: ActualizarPolizaInput) =>
    api.patch<Poliza>(`/polizas/${id}`, datos),
  cambiarEstado: (id: string, datos: CambiarEstadoPolizaInput) =>
    api.post<Poliza>(`/polizas/${id}/estado`, datos),
  renovar: (id: string, datos: RenovarPolizaInput) =>
    api.post<Poliza>(`/polizas/${id}/renovar`, datos),
  aseguradoras: () => api.get<RespuestaPaginada<Aseguradora>>('/aseguradoras?page=1&pageSize=100'),
  cuotas: (id: string) => api.get<Cuota[]>(`/polizas/${id}/cuotas`),
  definirCuotas: (id: string, datos: DefinirPlanCuotasInput) =>
    api.put<Cuota[]>(`/polizas/${id}/cuotas`, datos),
  reprogramarCuotas: (id: string, datos: ReprogramarCuotasInput) =>
    api.patch<Cuota[]>(`/polizas/${id}/cuotas/reprogramar`, datos),
  documentos: (id: string) => api.get<DocumentoPoliza[]>(`/polizas/${id}/documentos`),
  subirDocumento: (id: string, archivo: File) => {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo);
    return apiFetch<DocumentoPoliza>(`/polizas/${id}/documentos`, {
      method: 'POST',
      body: cuerpo,
    });
  },
  descargarDocumento: (id: string, docId: string) => apiBlob(`/polizas/${id}/documentos/${docId}`),
  desactivarDocumento: (id: string, docId: string) =>
    api.post<DocumentoPoliza>(`/polizas/${id}/documentos/${docId}/desactivar`),
  // D10: catálogo de solo lectura, sin paginación.
  ramos: () => api.get<Ramo[]>('/ramos'),
  exportarCsv: (filtros: Omit<FiltrosPolizas, 'page' | 'pageSize'> = {}) =>
    apiBlob(`/polizas/exportar${construirQuery({ ...filtros })}`),
};
