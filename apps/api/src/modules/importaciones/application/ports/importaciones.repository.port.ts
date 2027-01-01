import type { ErrorImportacion, ResumenImportacion, TipoImportacion } from '@oasis/shared';
import type { ImportacionResumen } from '@oasis/shared';

import type {
  ClienteAImportar,
  PagoAseguradoraAImportar,
  PolizaAImportar,
  ReferenciasImportacion,
  ReferenciasPagosAseguradora,
} from '../../domain/importacion';

export const IMPORTACIONES_REPOSITORY = Symbol('ImportacionesRepositoryPort');

export interface EntradaReferencias {
  /** Identificaciones de clientes que hay que resolver (clientes o pólizas). */
  identificaciones: readonly string[];
}

export interface EntradaReferenciasPagos {
  aseguradoraId: string;
  identificaciones: readonly string[];
  referencias: readonly string[];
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
  aseguradoraId?: string | null;
  resumen: unknown;
}

export interface DatosImportacionPagos {
  archivoNombre: string;
  totalFilas: number;
  usuarioId: string;
  aseguradoraId: string;
  metodoPagoId: string;
  pagos: readonly PagoAseguradoraAImportar[];
  erroresPrevios: readonly ErrorImportacion[];
}

export interface ImportacionParaValidacion {
  id: string;
  tipo: TipoImportacion;
  pagoIdsRegistrados: string[];
}

export interface ImportacionesRepositoryPort {
  /** Catálogos y existentes que la revalidación necesita, en una sola tanda de consultas. */
  buscarReferencias(entrada: EntradaReferencias): Promise<ReferenciasImportacion>;
  /** HU-50: referencias de aseguradora, clientes, ramos, pólizas con saldo y referencias BD. */
  buscarReferenciasPagosAseguradora(
    entrada: EntradaReferenciasPagos,
  ): Promise<ReferenciasPagosAseguradora>;
  insertarClientes(filas: readonly ClienteAImportar[]): Promise<ResultadoInsercion>;
  insertarPolizas(filas: readonly PolizaAImportar[]): Promise<ResultadoInsercion>;
  crearImportacion(datos: DatosImportacionConfirmada): Promise<ResumenImportacion>;
  /** HU-50: crea la Importacion y los pagos REGISTRADO vinculados por `importacionId`. */
  crearImportacionConPagos(datos: DatosImportacionPagos): Promise<ResumenImportacion>;
  /** HU-50 (D3): busca la importación y los ids de sus pagos REGISTRADO en orden cronológico. */
  buscarParaValidacion(id: string): Promise<ImportacionParaValidacion | null>;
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
