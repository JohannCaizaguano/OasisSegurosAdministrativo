import type {
  ActualizarMiContactoClienteInput,
  CrearMiSolicitudClienteInput,
  DocumentoPoliza,
  MisPoliza,
  MiPagoDetalle,
  MiPolizaDetalle,
  MiRecibo,
  PagoCliente,
  RespuestaPaginada,
  SolicitudTitular,
} from '@oasis/shared';

import { api, apiBlob, apiFetch } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

/** D19: todo lo que el CLIENTE puede consultar de su propia cartera. */
export const portalApi = {
  polizas: (pagina: number) =>
    api.get<RespuestaPaginada<MisPoliza>>(
      `/mis-polizas${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
  poliza: (id: string) => api.get<MiPolizaDetalle>(`/mis-polizas/${id}`),
  documentosPoliza: (id: string) => api.get<DocumentoPoliza[]>(`/mis-polizas/${id}/documentos`),
  descargarDocumentoPoliza: (id: string, docId: string) =>
    apiBlob(`/mis-polizas/${id}/documentos/${docId}`),
  recibos: (pagina: number) =>
    api.get<RespuestaPaginada<MiRecibo>>(
      `/mis-recibos${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
  reportarPago: (datos: FormData) =>
    apiFetch<PagoCliente>('/mis-pagos', { method: 'POST', body: datos }),
  misPagos: (pagina: number) =>
    api.get<RespuestaPaginada<PagoCliente>>(
      `/mis-pagos${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
  miPago: (id: string) => api.get<MiPagoDetalle>(`/mis-pagos/${id}`),
  descargarComprobantePago: (id: string) => apiBlob(`/mis-pagos/${id}/comprobante`),
  misSolicitudes: (pagina: number) =>
    api.get<RespuestaPaginada<SolicitudTitular>>(
      `/mis-solicitudes${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
  crearMiSolicitud: (datos: CrearMiSolicitudClienteInput) =>
    api.post<SolicitudTitular>('/mis-solicitudes', datos),
  actualizarMiPerfil: (datos: ActualizarMiContactoClienteInput) =>
    api.patch<{ email: string; telefono?: string | null; direccion?: string | null }>(
      '/mi-perfil',
      datos,
    ),
};
