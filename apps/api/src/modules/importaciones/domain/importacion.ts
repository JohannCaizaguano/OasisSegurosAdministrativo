import type { EstadoPoliza, TipoIdentificacion } from '@oasis/shared';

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
  direccion?: string | null;
}

/** Fila de pólizas con el cliente, la aseguradora y el ramo ya resueltos. */
export interface PolizaAImportar {
  fila: number;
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

/** HU-50: fila de pago de aseguradora con su póliza ya resuelta, lista para insertar. */
export interface PagoAseguradoraAImportar {
  fila: number;
  polizaId: string;
  monto: string;
  fechaPago: string;
  referencia: string;
}

/** HU-50: proyección de una póliza con saldo calculado para validar RN-01, RN-02 y RN-23. */
export interface PolizaReferenciaPago {
  id: string;
  numero: string;
  clienteId: string;
  aseguradoraId: string;
  ramoId: string;
  estado: EstadoPoliza;
  fechaInicio: string;
  fechaFin: string;
  primaTotal: string;
  saldo: string;
}

/** Lo que el repositorio consulta una sola vez para revalidar todas las filas. */
export interface ReferenciasImportacion {
  clientesPorIdentificacion: ReadonlyMap<string, { id: string; activo: boolean }>;
  aseguradorasPorRuc: ReadonlyMap<string, string>;
  /** Código y nombre normalizados del ramo activo. */
  ramosPorCodigoONombre: ReadonlyMap<string, string>;
}

/** HU-50: referencias precargadas en tanda para validar pagos notificados por la aseguradora. */
export interface ReferenciasPagosAseguradora {
  aseguradoraExiste: boolean;
  aseguradoraActiva: boolean;
  clientesPorIdentificacion: ReadonlyMap<string, { id: string; activo: boolean }>;
  ramosPorCodigoONombre: ReadonlyMap<string, string>;
  polizasDeAseguradora: readonly PolizaReferenciaPago[];
  /** Clave `${clienteId}:${ramoId}` si el cliente tiene póliza de ese ramo en otra aseguradora. */
  polizasOtrasAseguradorasPorClienteRamo: ReadonlySet<string>;
  /** Referencias ya registradas en BD por `polizaId` (RN-22). */
  referenciasExistentesPorPoliza: ReadonlyMap<string, ReadonlySet<string>>;
  metodoDebitoBancarioId: string | null;
}
