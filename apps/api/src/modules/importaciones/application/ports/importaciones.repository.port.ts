import type { ErrorImportacion, ResumenImportacion, TipoImportacion } from '@oasis/shared';
import type { ImportacionResumen } from '@oasis/shared';

import type {
  ClienteAImportar,
  PolizaAImportar,
  ReferenciasImportacion,
} from '../../domain/importacion';

export const IMPORTACIONES_REPOSITORY = Symbol('ImportacionesRepositoryPort');

export interface EntradaReferencias {
  /** Identificaciones de clientes que hay que resolver (clientes o pólizas). */
  identificaciones: readonly string[];
}

export interface ResultadoInsercion {
  insertadas: number;
  /** Filas que la base rechazó al confirmar, con su número de fila. */
  errores: ErrorImportacion[];
}

export interface DatosImportacionConfirmada {
  tipo: TipoImportacion;
  archivoNombre: string;
  totalFilas: number;
  importadas: number;
  conError: number;
  usuarioId: string;
  resumen: unknown;
}

export interface ImportacionesRepositoryPort {
  /** Catálogos y existentes que la revalidación necesita, en una sola tanda de consultas. */
  buscarReferencias(entrada: EntradaReferencias): Promise<ReferenciasImportacion>;
  insertarClientes(filas: readonly ClienteAImportar[]): Promise<ResultadoInsercion>;
  insertarPolizas(filas: readonly PolizaAImportar[]): Promise<ResultadoInsercion>;
  crearImportacion(datos: DatosImportacionConfirmada): Promise<ResumenImportacion>;
  /** HU-80: historial paginado, lo más reciente primero. */
  listar(filtros: FiltrosImportaciones): Promise<{ items: ImportacionResumen[]; total: number }>;
  /** HU-80: solo las filas que fallaron en la confirmación; `null` si no existe. */
  buscarErrores(id: string): Promise<ImportacionConErrores | null>;
}

export interface FiltrosImportaciones {
  tipo?: TipoImportacion;
  pagina: number;
  porPagina: number;
}

export interface ImportacionConErrores {
  nombreArchivo: string;
  errores: ErrorImportacion[];
}
