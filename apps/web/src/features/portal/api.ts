import type { MisPoliza, MiPolizaDetalle, MiRecibo, RespuestaPaginada } from '@oasis/shared';

import { api } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

/** D19: todo lo que el CLIENTE puede consultar de su propia cartera. */
export const portalApi = {
  polizas: (pagina: number) =>
    api.get<RespuestaPaginada<MisPoliza>>(
      `/mis-polizas${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
  poliza: (id: string) => api.get<MiPolizaDetalle>(`/mis-polizas/${id}`),
  recibos: (pagina: number) =>
    api.get<RespuestaPaginada<MiRecibo>>(
      `/mis-recibos${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
};
