import type {
  ErrorImportacion,
  ImportacionResumen,
  ResumenImportacion,
  RespuestaPaginada,
  TipoImportacion,
  VistaPreviaImportacion,
} from '@oasis/shared';

import { api, apiBlob, apiFetch } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export type FormatoPlantilla = 'xlsx' | 'csv';

/** D10: el API guarda en `resumen` los errores de la confirmación (`{ errores: ErrorImportacion[] }`). */
export interface ResumenImportacionDetallado extends Omit<ResumenImportacion, 'resumen'> {
  resumen: { errores: ErrorImportacion[] };
}

export const importacionesApi = {
  /** D9: el archivo va en memoria; el navegador pone el boundary del multipart. */
  vistaPrevia: ({ tipo, archivo }: { tipo: TipoImportacion; archivo: File }) => {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo);
    cuerpo.append('tipo', tipo);
    return apiFetch<VistaPreviaImportacion>('/importaciones/vista-previa', {
      method: 'POST',
      body: cuerpo,
    });
  },
  confirmar: (id: string) =>
    api.post<ResumenImportacionDetallado>(`/importaciones/${id}/confirmar`, { confirmado: true }),
  /** D11: la plantilla la genera el API; el cliente no la construye. */
  plantilla: ({ tipo, formato }: { tipo: TipoImportacion; formato: FormatoPlantilla }) =>
    apiBlob(`/importaciones/plantillas/${tipo}?formato=${formato}`),
  /** HU-80: el historial de importaciones del personal, de la más reciente a la más antigua. */
  listar: (pagina: number) =>
    api.get<RespuestaPaginada<ImportacionResumen>>(
      `/importaciones${construirQuery({ page: pagina, pageSize: 8 })}`,
    ),
  erroresCsv: (id: string) => apiBlob(`/importaciones/${id}/errores.csv`),
};
