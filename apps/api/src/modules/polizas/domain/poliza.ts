import type { EstadoPoliza, PolizaEnlace } from '@oasis/shared';

import { Entity } from '../../../shared-kernel/entity';
import type { CuotaProxima, CuotaVencida } from './avance-poliza';

export interface PropsPoliza {
  id: string;
  numero: string;
  clienteId: string;
  aseguradoraId: string;
  ramoId: string;
  /** Nombre visible del ramo (catálogo `Ramo`). */
  ramo: string;
  /** Código estable del ramo: no cambia si el catálogo renombra el ramo. */
  ramoCodigo: string;
  primaTotal: string;
  /** D6 de S6: prima total menos lo pagado y validado (ADR-020). */
  saldo: string;
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoPoliza;
  /** HU-51 (D17): textos libres; null si no se capturaron. */
  cobertura: string | null;
  condiciones: string | null;
  bienAsegurado?: string | null;
  beneficiarios?: string | null;
  deducible?: string | null;
  /** D11: si tiene pagos VALIDADOS, la prima no se puede editar. */
  tienePagosValidados: boolean;
  /** RN-16 (D15): tiene al menos una cuota VENCIDA. */
  enMora: boolean;
  /** HU-67: días calendario hasta `fechaFin` en Guayaquil (`null` si no está VIGENTE). */
  diasParaVencer?: number | null;
  /** HU-68: enlaces a la póliza anterior y a la renovación resultante. */
  polizaAnterior?: PolizaEnlace | null;
  renovacion?: PolizaEnlace | null;
  clienteNombre?: string;
  aseguradoraNombre?: string;
  /** D25: solo las lecturas del portal cargan las cuotas; en el resto quedan en `null`. */
  proximaCuota?: CuotaProxima | null;
  cuotaVencida?: CuotaVencida | null;
  createdAt: string;
  updatedAt: string;
}

export class Poliza extends Entity<PropsPoliza> {
  private constructor(props: PropsPoliza) {
    super(props);
  }

  static reconstituir(props: PropsPoliza): Poliza {
    return new Poliza(props);
  }

  get numero(): string {
    return this.props.numero;
  }

  get clienteId(): string {
    return this.props.clienteId;
  }

  get aseguradoraId(): string {
    return this.props.aseguradoraId;
  }

  get ramoId(): string {
    return this.props.ramoId;
  }

  get ramo(): string {
    return this.props.ramo;
  }

  get ramoCodigo(): string {
    return this.props.ramoCodigo;
  }

  get primaTotal(): string {
    return this.props.primaTotal;
  }

  get saldo(): string {
    return this.props.saldo;
  }

  get fechaInicio(): string {
    return this.props.fechaInicio;
  }

  get fechaFin(): string {
    return this.props.fechaFin;
  }

  get estado(): EstadoPoliza {
    return this.props.estado;
  }

  get cobertura(): string | null {
    return this.props.cobertura;
  }

  get condiciones(): string | null {
    return this.props.condiciones;
  }

  get bienAsegurado(): string | null {
    return this.props.bienAsegurado ?? null;
  }

  get beneficiarios(): string | null {
    return this.props.beneficiarios ?? null;
  }

  get deducible(): string | null {
    return this.props.deducible ?? null;
  }

  get tienePagosValidados(): boolean {
    return this.props.tienePagosValidados;
  }

  get enMora(): boolean {
    return this.props.enMora;
  }

  get diasParaVencer(): number | null {
    return this.props.diasParaVencer ?? null;
  }

  get polizaAnterior(): PolizaEnlace | null {
    return this.props.polizaAnterior ?? null;
  }

  get renovacion(): PolizaEnlace | null {
    return this.props.renovacion ?? null;
  }

  get clienteNombre(): string | undefined {
    return this.props.clienteNombre;
  }

  get aseguradoraNombre(): string | undefined {
    return this.props.aseguradoraNombre;
  }

  get proximaCuota(): CuotaProxima | null {
    return this.props.proximaCuota ?? null;
  }

  get cuotaVencida(): CuotaVencida | null {
    return this.props.cuotaVencida ?? null;
  }

  get createdAt(): string {
    return this.props.createdAt;
  }

  get updatedAt(): string {
    return this.props.updatedAt;
  }
}
