import type {
  ActualizarMetodoPagoInput,
  ActualizarRamoInput,
  CrearMetodoPagoInput,
  CrearRamoInput,
  MetodoPagoDetalle,
  RamoDetalle,
} from '@oasis/shared';

import { api } from '@/lib/api-client';

export const catalogosApi = {
  listarRamos: () => api.get<RamoDetalle[]>('/ramos?incluirInactivos=true'),
  crearRamo: (datos: CrearRamoInput) => api.post<RamoDetalle>('/ramos', datos),
  actualizarRamo: (id: string, datos: ActualizarRamoInput) =>
    api.patch<RamoDetalle>(`/ramos/${id}`, datos),
  desactivarRamo: (id: string) => api.post<RamoDetalle>(`/ramos/${id}/desactivar`),
  reactivarRamo: (id: string) => api.post<RamoDetalle>(`/ramos/${id}/reactivar`),

  listarMetodosPago: () => api.get<MetodoPagoDetalle[]>('/metodos-pago?incluirInactivos=true'),
  crearMetodoPago: (datos: CrearMetodoPagoInput) =>
    api.post<MetodoPagoDetalle>('/metodos-pago', datos),
  actualizarMetodoPago: (id: string, datos: ActualizarMetodoPagoInput) =>
    api.patch<MetodoPagoDetalle>(`/metodos-pago/${id}`, datos),
  desactivarMetodoPago: (id: string) =>
    api.post<MetodoPagoDetalle>(`/metodos-pago/${id}/desactivar`),
  reactivarMetodoPago: (id: string) => api.post<MetodoPagoDetalle>(`/metodos-pago/${id}/reactivar`),
};
