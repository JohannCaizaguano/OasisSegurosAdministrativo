import type { EstadoPago, EstadoPoliza, MetodoPago, TipoIdentificacion } from '@oasis/shared';
import type { EstadoSolicitudTitular, TipoSolicitudTitular } from '@oasis/shared';

import type {
  DatosAnonimizadosCliente,
  DatosAnonimizadosUsuario,
} from '../../domain/anonimizacion';
import type { SolicitudTitular } from '../../domain/solicitud-titular';

export const SOLICITUDES_TITULAR_REPOSITORY = Symbol('SolicitudesTitularRepositoryPort');

/** Cliente al que se le registra la solicitud; `null` si el id no existe. */
export interface ClienteDeSolicitud {
  id: string;
  nombre: string;
}

export interface DatosResolverSolicitud {
  resueltaPorId: string;
  resueltaEn: Date;
  nota: string;
}

/**
 * D13: la eliminación marca la solicitud RESUELTA y anonimiza cliente, cuenta y recibos en una
 * sola transacción. Los valores sintéticos los decide el dominio.
 */
export interface DatosEliminacionTitular {
  solicitudId: string;
  resueltaPorId: string;
  resueltaEn: Date;
  nota: string;
  cliente: DatosAnonimizadosCliente;
  usuario: DatosAnonimizadosUsuario;
}

export interface ResultadoEliminacion {
  solicitud: SolicitudTitular;
  /** Cuenta del cliente cuyas sesiones hay que cerrar; `null` si no tenía cuenta. */
  usuarioId: string | null;
}

/** D13: datos personales y su historial, sin la sal ni el payload canónico de los recibos. */
export interface ExportacionTitular {
  cliente: {
    id: string;
    tipoIdentificacion: TipoIdentificacion;
    identificacion: string;
    nombres: string | null;
    apellidos: string | null;
    razonSocial: string | null;
    email: string;
    telefono: string | null;
    activo: boolean;
    creadoEn: string;
    actualizadoEn: string;
  };
  polizas: {
    numero: string;
    ramo: string;
    aseguradora: string;
    primaTotal: string;
    cobertura: string | null;
    condiciones: string | null;
    fechaInicio: string;
    fechaFin: string;
    estado: EstadoPoliza;
  }[];
  pagos: {
    numeroPoliza: string;
    monto: string;
    fechaPago: string;
    metodo: MetodoPago;
    referencia: string | null;
    estado: EstadoPago;
    validadoEn: string | null;
    rechazadoEn: string | null;
  }[];
  recibos: {
    codigo: string;
    estado: string;
    creadoEn: string;
    ancladoEn: string | null;
    anuladoEn: string | null;
  }[];
}

/** HU-81 y HU-84: filtros del listado; `clienteId` lo fija el portal (RN-07). */
export interface FiltrosSolicitudes {
  clienteId?: string;
  tipo?: TipoSolicitudTitular;
  estado?: EstadoSolicitudTitular;
  q?: string;
  pagina: number;
  porPagina: number;
}

export interface SolicitudesTitularRepositoryPort {
  crear(solicitud: SolicitudTitular): Promise<SolicitudTitular>;
  /** D12: ordenadas por vencimiento, lo más urgente primero. */
  listar(filtros: FiltrosSolicitudes): Promise<{ items: SolicitudTitular[]; total: number }>;
  buscarPorId(id: string): Promise<SolicitudTitular | null>;
  buscarCliente(clienteId: string): Promise<ClienteDeSolicitud | null>;
  /** D12: marca RESUELTA con nota, autor y fecha; falla si ya no está PENDIENTE. */
  resolver(id: string, datos: DatosResolverSolicitud): Promise<SolicitudTitular>;
  eliminarTitular(datos: DatosEliminacionTitular): Promise<ResultadoEliminacion>;
  /** D13: `null` si el cliente no existe o ya fue anonimizado. */
  datosDelTitular(clienteId: string): Promise<ExportacionTitular | null>;
}
