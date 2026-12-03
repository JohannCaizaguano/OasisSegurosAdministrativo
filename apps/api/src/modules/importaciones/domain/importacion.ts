import type { TipoIdentificacion } from '@oasis/shared';

/** Una fila válida con el número de fila del archivo (la cabecera es la 1). */
export interface FilaValidada<T> {
  fila: number;
  datos: T;
}

/** Fila de clientes lista para insertar (misma forma que el alta manual). */
export interface ClienteAImportar {
  fila: number;
  tipoIdentificacion: TipoIdentificacion;
  identificacion: string;
  nombres?: string;
  apellidos?: string;
  razonSocial?: string;
  email: string;
  telefono?: string;
}

/** Fila de pólizas con el cliente, la aseguradora y el ramo ya resueltos. */
export interface PolizaAImportar {
  fila: number;
  numero: string;
  clienteId: string;
  aseguradoraId: string;
  ramoId: string;
  primaTotal: string;
  fechaInicio: string;
  fechaFin: string;
  numeroCuotas: number;
  cobertura?: string;
  condiciones?: string;
}

/** Lo que el repositorio consulta una sola vez para revalidar todas las filas. */
export interface ReferenciasImportacion {
  clientesPorIdentificacion: ReadonlyMap<string, { id: string; activo: boolean }>;
  numerosDePoliza: ReadonlySet<string>;
  aseguradorasPorRuc: ReadonlyMap<string, string>;
  /** Código y nombre normalizados del ramo activo. */
  ramosPorCodigoONombre: ReadonlyMap<string, string>;
}
