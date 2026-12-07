import type { EstadoPago, EstadoPoliza, MetodoPago } from '@oasis/shared';

import type { DatosNuevoRecibo, Recibo } from '../../../recibos/domain/recibo';
import type { Pago } from '../../domain/pago';

export const PAGOS_REPOSITORY = Symbol('PagosRepositoryPort');

export interface FiltrosPagos {
  estado?: EstadoPago;
  polizaId?: string;
  clienteId?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  /** D15, solo para el personal: REGISTRADO primero. Sin ella, lo más reciente primero. */
  porValidarPrimero?: boolean;
  /** Portal (HU-29): el listado del cliente muestra su recibo; el del personal no lo usa. */
  conRecibo?: boolean;
  pagina: number;
  porPagina: number;
}

export interface PaginaPagos {
  items: Pago[];
  total: number;
}

export interface DatosCrearPago {
  polizaId: string;
  monto: string;
  fechaPago: string;
  metodoPagoId: string;
  registradoPorId: string | null;
  referencia: string;
}

/** Entrada de aplicación: el método llega como código del catálogo. */
export interface ComandoCrearPago extends Omit<DatosCrearPago, 'metodoPagoId'> {
  metodo: MetodoPago;
}

/** Proyección mínima del catálogo de métodos de pago que usa el módulo. */
export interface MetodoPagoResumen {
  id: string;
  codigo: MetodoPago;
}

export interface DatosValidarPago {
  pagoId: string;
  validadoPorId: string;
  validadoEn: Date;
  /** Nota de auditoría del operador; interna, no se ancla. */
  nota?: string | null;
  recibo: DatosNuevoRecibo;
}

export interface ResultadoValidacion {
  pago: Pago;
  recibo: Recibo;
}

/** D14: el pago con lo que aplicó a cada cuota. */
export interface DetallePago {
  pago: Pago;
  aplicaciones: { cuotaNumero: number; monto: string }[];
}

export interface PagosRepositoryPort {
  crear(datos: DatosCrearPago): Promise<Pago>;
  listar(filtros: FiltrosPagos): Promise<PaginaPagos>;
  buscarPorId(id: string): Promise<Pago | null>;
  /** D19: con `clienteId`, el pago de otro cliente entra en el `where` y no se encuentra. */
  buscarDetalle(id: string, clienteId?: string): Promise<DetallePago | null>;
  /**
   * En UNA transacción: bloquea las cuotas de la póliza, exige RN-02 con ellas, aplica el pago
   * (HU-36), marca el pago VALIDADO y crea el Recibo PENDIENTE_ANCLAJE.
   */
  validarYCrearRecibo(datos: DatosValidarPago): Promise<ResultadoValidacion>;
  rechazar(id: string, rechazadoPorId: string, cuando: Date, motivo: string): Promise<Pago>;
  /** Resuelve un método de pago activo por su código (catálogo `MetodoPago`). */
  buscarMetodoPago(codigo: MetodoPago): Promise<MetodoPagoResumen | null>;
  /** D14/HU-66 (RN-01): estado y fechaFin (`YYYY-MM-DD`) de la póliza; `null` si no existe. */
  vigenciaPoliza(polizaId: string): Promise<{ estado: EstadoPoliza; fechaFin: string } | null>;
  /** D7: `primaTotal − Σ pagos VALIDADOS` como decimal de dos cifras; `null` si no existe. */
  saldoPoliza(polizaId: string): Promise<string | null>;
}
