import type { EstadoPago, EstadoRecibo, MetodoPago } from '@oasis/shared';

import { Entity } from '../../../shared-kernel/entity';

export interface PropsPago {
  id: string;
  polizaId: string;
  numeroPoliza?: string;
  monto: string;
  fechaPago: string;
  metodoPagoId: string;
  /** Código del método de pago (catálogo `MetodoPago`). */
  metodo: MetodoPago;
  referencia: string | null;
  estado: EstadoPago;
  registradoPorId: string | null;
  validadoPorId: string | null;
  validadoEn: string | null;
  rechazadoPorId: string | null;
  rechazadoEn: string | null;
  /** Motivo obligatorio del rechazo (HU-19). */
  motivoRechazo: string | null;
  /** Nota de auditoría del operador. Interna: nunca se ancla. */
  nota: string | null;
  comprobanteRuta?: string | null;
  comprobanteNombre?: string | null;
  comprobanteMime?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Recibo emitido al validar; ausente si la consulta no lo leyó. */
  recibo?: ReciboDelPago | null;
  /** Datos del dueño de la póliza, para los correos de HU-39 (D16). */
  clienteEmail?: string | null;
  clienteNombre?: string | null;
}

export interface ReciboDelPago {
  id: string;
  codigo: string;
  estado: EstadoRecibo;
}

export class Pago extends Entity<PropsPago> {
  private constructor(props: PropsPago) {
    super(props);
  }

  static reconstituir(props: PropsPago): Pago {
    return new Pago(props);
  }

  get polizaId(): string {
    return this.props.polizaId;
  }

  get numeroPoliza(): string | undefined {
    return this.props.numeroPoliza;
  }

  get monto(): string {
    return this.props.monto;
  }

  get fechaPago(): string {
    return this.props.fechaPago;
  }

  get metodo(): MetodoPago {
    return this.props.metodo;
  }

  get metodoPagoId(): string {
    return this.props.metodoPagoId;
  }

  get referencia(): string | null {
    return this.props.referencia;
  }

  get estado(): EstadoPago {
    return this.props.estado;
  }

  get registradoPorId(): string | null {
    return this.props.registradoPorId;
  }

  get validadoPorId(): string | null {
    return this.props.validadoPorId;
  }

  get validadoEn(): string | null {
    return this.props.validadoEn;
  }

  get rechazadoPorId(): string | null {
    return this.props.rechazadoPorId;
  }

  get rechazadoEn(): string | null {
    return this.props.rechazadoEn;
  }

  get motivoRechazo(): string | null {
    return this.props.motivoRechazo;
  }

  get nota(): string | null {
    return this.props.nota;
  }

  get comprobanteRuta(): string | null {
    return this.props.comprobanteRuta ?? null;
  }

  get comprobanteNombre(): string | null {
    return this.props.comprobanteNombre ?? null;
  }

  get comprobanteMime(): string | null {
    return this.props.comprobanteMime ?? null;
  }

  get tieneComprobante(): boolean {
    return Boolean(this.props.comprobanteRuta);
  }

  get createdAt(): string {
    return this.props.createdAt;
  }

  get updatedAt(): string {
    return this.props.updatedAt;
  }

  get recibo(): ReciboDelPago | null {
    return this.props.recibo ?? null;
  }

  get clienteEmail(): string | null {
    return this.props.clienteEmail ?? null;
  }

  get clienteNombre(): string | null {
    return this.props.clienteNombre ?? null;
  }

  puedeValidarse(): boolean {
    return this.props.estado === 'REGISTRADO';
  }

  puedeRechazarse(): boolean {
    return this.props.estado === 'REGISTRADO';
  }

  /** HU-18 (D9): hoy no hay edición de pagos; si se agrega, solo aplica a los REGISTRADOS. */
  puedeEditarse(): boolean {
    return this.props.estado === 'REGISTRADO';
  }
}
