import type { BusquedaGlobalRespuesta } from '@oasis/shared';

import { api } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

/** HU-57: búsqueda global del personal; el API ya aplica RN-07 al rol CLIENTE. */
export const busquedaApi = {
  buscar: (q: string) => api.get<BusquedaGlobalRespuesta>(`/busqueda${construirQuery({ q })}`),
};
