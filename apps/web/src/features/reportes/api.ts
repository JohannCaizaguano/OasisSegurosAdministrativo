import type {
  CarteraVencidaQuery,
  CarteraVencidaRespuesta,
  ConciliacionAseguradoraQuery,
  ConciliacionAseguradoraRespuesta,
} from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export type FormatoReporte = 'csv' | 'pdf';

export const reportesApi = {
  conciliacion: (filtros: ConciliacionAseguradoraQuery) =>
    api.get<ConciliacionAseguradoraRespuesta>(
      `/reportes/conciliacion${construirQuery({ ...filtros, formato: 'json' })}`,
    ),
  descargarConciliacion: (filtros: ConciliacionAseguradoraQuery & { formato: FormatoReporte }) =>
    apiBlob(`/reportes/conciliacion${construirQuery({ ...filtros })}`),
  carteraVencida: (filtros: CarteraVencidaQuery = {}) =>
    api.get<CarteraVencidaRespuesta>(
      `/reportes/cartera-vencida${construirQuery({ ...filtros, formato: 'json' })}`,
    ),
  descargarCarteraVencida: (filtros: CarteraVencidaQuery & { formato: FormatoReporte }) =>
    apiBlob(`/reportes/cartera-vencida${construirQuery({ ...filtros })}`),
};
