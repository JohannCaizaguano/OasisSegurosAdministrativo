import type { EstadoSolicitudTitular, TipoSolicitudTitular } from '@oasis/shared';

import { Entity } from '../../../shared-kernel/entity';
import { solicitudYaResuelta } from './errores';

/** D12: el plazo de atención es de 10 días calendario desde la recepción. */
export const DIAS_VENCIMIENTO_SOLICITUD = 10;

/** D12: el listado destaca las que vencen en dos días o menos. */
export const DIAS_AVISO_POR_VENCER = 2;

const DIA_MS = 24 * 60 * 60 * 1000;

export interface PropsSolicitudTitular {
  id: string;
  clienteId: string;
  /** Nombre visible del cliente al registrar la solicitud; el listado lo pinta sin otra consulta. */
  clienteNombre: string;
  tipo: TipoSolicitudTitular;
  estado: EstadoSolicitudTitular;
  recibidaEn: string;
  venceEn: string;
  resueltaEn: string | null;
  resueltaPorId: string | null;
  /** Lo que escribió el cliente al pedirla; se conserva tras la resolución. */
  detalleCliente: string | null;
  /** Respuesta del personal al resolverla. */
  nota: string | null;
}

export interface DatosNuevaSolicitud {
  id: string;
  clienteId: string;
  clienteNombre: string;
  tipo: TipoSolicitudTitular;
  recibidaEn: Date;
  /** HU-84: lo que el cliente describe al pedirla desde el portal. */
  detalleCliente?: string;
}

/**
 * Solicitud del titular de los datos personales (HU-53, D12): nace PENDIENTE con su vencimiento
 * a 10 días calendario y la resuelve el personal con una nota.
 */
export class SolicitudTitular extends Entity<PropsSolicitudTitular> {
  private constructor(props: PropsSolicitudTitular) {
    super(props);
  }

  static nueva(datos: DatosNuevaSolicitud): SolicitudTitular {
    return new SolicitudTitular({
      id: datos.id,
      clienteId: datos.clienteId,
      clienteNombre: datos.clienteNombre,
      tipo: datos.tipo,
      estado: 'PENDIENTE',
      recibidaEn: datos.recibidaEn.toISOString(),
      // Días calendario: se suma sobre el instante de recepción, sin horas hábiles ni feriados.
      venceEn: new Date(
        datos.recibidaEn.getTime() + DIAS_VENCIMIENTO_SOLICITUD * DIA_MS,
      ).toISOString(),
      resueltaEn: null,
      resueltaPorId: null,
      detalleCliente: datos.detalleCliente ?? null,
      nota: null,
    });
  }

  static reconstituir(props: PropsSolicitudTitular): SolicitudTitular {
    return new SolicitudTitular(props);
  }

  get clienteId(): string {
    return this.props.clienteId;
  }

  get clienteNombre(): string {
    return this.props.clienteNombre;
  }

  get tipo(): TipoSolicitudTitular {
    return this.props.tipo;
  }

  get estado(): EstadoSolicitudTitular {
    return this.props.estado;
  }

  get recibidaEn(): string {
    return this.props.recibidaEn;
  }

  get venceEn(): string {
    return this.props.venceEn;
  }

  get resueltaEn(): string | null {
    return this.props.resueltaEn;
  }

  get resueltaPorId(): string | null {
    return this.props.resueltaPorId;
  }

  get detalleCliente(): string | null {
    return this.props.detalleCliente;
  }

  get nota(): string | null {
    return this.props.nota;
  }

  estaPendiente(): boolean {
    return this.props.estado === 'PENDIENTE';
  }

  /** D13: la eliminación es irreversible y solo la puede resolver el ADMIN. */
  soloAdmin(): boolean {
    return this.props.tipo === 'ELIMINACION';
  }

  /**
   * D12: «por vencer» es una solicitud PENDIENTE a la que le faltan dos días o menos. Una ya
   * vencida también entra: es lo más urgente del listado.
   */
  porVencer(hoy: Date): boolean {
    if (!this.estaPendiente()) {
      return false;
    }
    return this.diasParaVencer(hoy) <= DIAS_AVISO_POR_VENCER;
  }

  diasParaVencer(hoy: Date): number {
    return Math.ceil((Date.parse(this.props.venceEn) - hoy.getTime()) / DIA_MS);
  }

  /** Una solicitud resuelta o rechazada no se vuelve a tocar. */
  exigirPendiente(): void {
    if (!this.estaPendiente()) {
      throw solicitudYaResuelta();
    }
  }

  /** D12: se resuelve una sola vez, con nota, autor y fecha. */
  resolver(nota: string, resueltaPorId: string, cuando: Date): void {
    this.exigirPendiente();
    this.props.estado = 'RESUELTA';
    this.props.nota = nota;
    this.props.resueltaPorId = resueltaPorId;
    this.props.resueltaEn = cuando.toISOString();
  }
}
