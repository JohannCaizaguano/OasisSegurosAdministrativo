import type { EstadoSistemaRespuesta } from '@oasis/shared';

import { api } from '@/lib/api-client';

/** HU-56: salud del sistema para la pestaña Sistema del hub de administración. */
export const sistemaApi = {
  estado: () => api.get<EstadoSistemaRespuesta>('/sistema/estado'),
  ejecutarTarea: (nombre: string) =>
    api.post<unknown>(`/sistema/tareas/${encodeURIComponent(nombre)}/ejecutar`),
};
