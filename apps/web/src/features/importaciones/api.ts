import type {
  ErrorImportacion,
  ImportacionResumen,
  ResultadoValidacionCarga,
  ResumenImportacion,
  RespuestaPaginada,
  TipoImportacion,
  VistaPreviaImportacion,
} from '@oasis/shared';

import { api, apiBlob, apiFetch } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export type FormatoPlantilla = 'xlsx' | 'csv';

/** D10 y HU-50: el API guarda en `resumen` los errores (y `pagoIds` en cargas de pagos). */
export interface ResumenImportacionDetallado extends Omit<ResumenImportacion, 'resumen'> {
  resumen: { errores: ErrorImportacion[]; pagoIds?: string[] };
}

export interface SolicitarVistaPreviaInput {
  tipo: TipoImportacion;
  archivo: File;
  aseguradoraId?: string;
}

export interface ConfirmarImportacionOpciones {
  id: string;
  resoluciones?: Record<string, string>;
}

export const importacionesApi = {
  /** D9 y HU-50: el archivo va en memoria; el navegador pone el boundary del multipart. */
  vistaPrevia: ({ tipo, archivo, aseguradoraId }: SolicitarVistaPreviaInput) => {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo);
    cuerpo.append('tipo', tipo);
    if (aseguradoraId) {
      cuerpo.append('aseguradoraId', aseguradoraId);
    }
    return apiFetch<VistaPreviaImportacion>('/importaciones/vista-previa', {
      method: 'POST',
      body: cuerpo,
    });
  },
  confirmar: (entrada: string | ConfirmarImportacionOpciones) => {
    const id = typeof entrada === 'string' ? entrada : entrada.id;
    const resoluciones = typeof entrada === 'string' ? undefined : entrada.resoluciones;
    return api.post<ResumenImportacionDetallado>(`/importaciones/${id}/confirmar`, {
      confirmado: true,
      ...(resoluciones && Object.keys(resoluciones).length > 0 ? { resoluciones } : {}),
    });
  },
  /** HU-50: valida en bloque los pagos REGISTRADO creados por una carga de aseguradora. */
  validarPagosDeCarga: (importacionId: string) =>
    api.post<ResultadoValidacionCarga>(`/importaciones/${importacionId}/validar-pagos`, {
      confirmado: true,
    }),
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
