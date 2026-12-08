import type {
  AnularReciboInput,
  EstadoRecibo,
  ReciboDetalle,
  ReciboImprimible,
  ReciboResumen,
  ReenviarCorreoReciboRespuesta,
  RegistroBitacora,
  RespuestaPaginada,
} from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface RegistroAccionRecibo {
  usuarioEmail: string;
  creadoEn: string;
}

export interface FiltrosRecibos {
  page: number;
  pageSize: number;
  estado?: EstadoRecibo;
  /** D19: «En proceso» son dos estados en una sola consulta (`ENVIADO,PENDIENTE_ANCLAJE`). */
  estados?: EstadoRecibo[];
  /** HU-10 (D7): los recibos de la ficha del cliente. */
  clienteId?: string;
  polizaId?: string;
  desde?: string;
  hasta?: string;
  q?: string;
}

export const recibosApi = {
  listar: ({ estados, ...filtros }: FiltrosRecibos) =>
    api.get<RespuestaPaginada<ReciboResumen>>(
      `/recibos${construirQuery({ ...filtros, estados: estados?.join(',') })}`,
    ),
  obtener: (id: string) => api.get<ReciboDetalle>(`/recibos/${id}`),
  imprimible: (id: string) => api.get<ReciboImprimible>(`/recibos/${id}/imprimible`),
  /** El API responde 404 si el recibo no es del cliente de la sesión. */
  miImprimible: (id: string) => api.get<ReciboImprimible>(`/mis-recibos/${id}/imprimible`),
  descargarPdf: (id: string) => apiBlob(`/recibos/${id}/pdf`),
  descargarMiPdf: (id: string) => apiBlob(`/mis-recibos/${id}/pdf`),
  reenviarCorreo: (id: string) =>
    api.post<ReenviarCorreoReciboRespuesta>(`/recibos/${id}/reenviar-correo`),
  reintentar: (id: string) => api.post<ReciboDetalle>(`/recibos/${id}/reintentar`),
  /** HU-27 (D17): solo el ADMIN anula y solo un recibo ANCLADO. */
  anular: (id: string, datos: AnularReciboInput) =>
    api.post<ReciboDetalle>(`/recibos/${id}/anular`, datos),
  /** D10: quién reintentó por última vez, leído de la bitácora (solo ADMIN). */
  ultimoReintento: async (id: string): Promise<RegistroAccionRecibo | null> =>
    leerAccion(id, 'REINTENTAR'),
  /** D17: quién anuló el recibo, también de la bitácora (solo ADMIN). */
  quienAnulo: async (id: string): Promise<RegistroAccionRecibo | null> => leerAccion(id, 'ANULAR'),
};

async function leerAccion(
  id: string,
  accion: 'REINTENTAR' | 'ANULAR',
): Promise<RegistroAccionRecibo | null> {
  const pagina = await api.get<RespuestaPaginada<RegistroBitacora>>(
    `/bitacora${construirQuery({ page: 1, pageSize: 1, accion, entidad: 'Recibo', entidadId: id })}`,
  );
  const registro = pagina.data[0];
  return registro
    ? {
        usuarioEmail: registro.usuario?.email ?? registro.usuarioEmail ?? 'Sistema',
        creadoEn: registro.creadoEn,
      }
    : null;
}
