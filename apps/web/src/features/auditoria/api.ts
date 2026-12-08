import type { AccionAuditoria, RegistroBitacora, RespuestaPaginada } from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface FiltrosBitacora {
  page: number;
  pageSize: number;
  usuarioId?: string;
  accion?: AccionAuditoria;
  desde?: string;
  hasta?: string;
}

/** HU-85: la exportación respeta los filtros pero no la paginación. */
export type FiltrosExportacionBitacora = Omit<FiltrosBitacora, 'page' | 'pageSize'>;

export type UsuarioFiltro = { id: string; email: string };

export const auditoriaApi = {
  listar: (filtros: FiltrosBitacora) =>
    api.get<RespuestaPaginada<RegistroBitacora>>(`/bitacora${construirQuery({ ...filtros })}`),
  // ponytail: lista todos los usuarios con actividad en la bitácora; si crece, buscar por correo.
  listarUsuarios: () => api.get<UsuarioFiltro[]>('/bitacora/usuarios'),
  exportar: (filtros: FiltrosExportacionBitacora) =>
    apiBlob(`/bitacora/exportar${construirQuery({ ...filtros })}`),
};
