import type { EstadoPago, EstadoRecibo, MetodoPago } from '@oasis/shared';

import type { Recibo } from '../../domain/recibo';

export const RECIBOS_REPOSITORY = Symbol('RecibosRepositoryPort');

export interface FiltrosRecibos {
  estado?: EstadoRecibo;
  /** Vista «En proceso» (D19): varios estados en un solo filtro (`estado IN (...)`). */
  estados?: EstadoRecibo[];
  /** D7 de S6: recibos de las pólizas de un cliente (ficha). */
  clienteId?: string;
  polizaId?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  pagina: number;
  porPagina: number;
}

export interface DatosCorreoRecibo {
  id: string;
  codigo: string;
  anonimizadoEn: string | null;
  estadoPago: EstadoPago;
  monto: string;
  fechaPago: string;
  numeroPoliza: string;
  clienteNombre: string;
  clienteEmail: string;
}

export interface PaginaRecibos {
  items: Recibo[];
  total: number;
}

/** Proyección del recibo imprimible (D7), leída con un solo `include`. */
export interface DatosReciboImprimible {
  codigo: string;
  estado: EstadoRecibo;
  creadoEn: string;
  ancladoEn: string | null;
  txHash: string | null;
  pago: { monto: string; fechaPago: string; metodo: MetodoPago; referencia: string | null };
  poliza: { numero: string; ramo: string; aseguradora: string; clienteId: string };
  cliente: { nombre: string; identificacion: string };
}

/** HU-27 (D17): lo que la anulación escribe y lo que necesita para revertir el pago. */
export interface DatosAnulacionRecibo {
  reciboId: string;
  pagoId: string;
  motivo: string;
  motivoHash: string;
  anuladoPorId: string;
  anuladoEn: Date;
}

/**
 * D19: el recibo que ve su dueño. Es la proyección de `miReciboSchema` y se lee con un `select`
 * que nunca toca la sal ni el payload canónico.
 */
export interface ReciboDelCliente {
  id: string;
  codigo: string;
  estado: EstadoRecibo;
  idOnchain: string;
  hashRecibo: string;
  txHash: string | null;
  creadoEn: string;
  enviadoEn: string | null;
  ancladoEn: string | null;
  numeroPoliza: string;
  monto: string;
  fechaPago: string;
}

/** D19: el `clienteId` va siempre en el `where`; nunca se filtra después. */
export interface FiltrosRecibosCliente {
  clienteId: string;
  estado?: EstadoRecibo;
  pagina: number;
  porPagina: number;
}

export interface RecibosRepositoryPort {
  buscarPorId(id: string): Promise<Recibo | null>;
  /** Incluye el `clienteId` de la póliza para filtrar al CLIENTE (RN-07). */
  buscarPorCodigo(codigo: string): Promise<Recibo | null>;
  /** D19: el listado del portal, paginado y filtrado por el cliente en el `where`. */
  listarDelCliente(
    filtros: FiltrosRecibosCliente,
  ): Promise<{ items: ReciboDelCliente[]; total: number }>;
  /** D19: el recibo de otro cliente es `null`. */
  buscarDelCliente(id: string, clienteId: string): Promise<ReciboDelCliente | null>;
  listar(filtros: FiltrosRecibos): Promise<PaginaRecibos>;
  buscarImprimible(id: string): Promise<DatosReciboImprimible | null>;
  buscarDatosCorreo(id: string): Promise<DatosCorreoRecibo | null>;
  guardar(recibo: Recibo): Promise<Recibo>;
  /**
   * D17: en UNA transacción anula el recibo, anula su pago, marca las aplicaciones como
   * revertidas y devuelve a las cuotas el valor aplicado, con su estado recalculado.
   */
  anular(datos: DatosAnulacionRecibo): Promise<Recibo>;
  /**
   * Recibos del outbox sin resolver antes de la fecha de corte: los
   * PENDIENTE_ANCLAJE por `creadoEn` y los ENVIADO por `enviadoEn`.
   */
  listarPendientes(antesDe: Date): Promise<Recibo[]>;
  contarPendientes(): Promise<number>;
  /** Anulados en la base (con `motivoHash`) entre dos fechas, para confirmar su anulación en cadena. */
  listarAnulacionesPorConfirmar(desde: Date, hasta: Date): Promise<Recibo[]>;
}
