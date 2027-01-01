import type {
  ActualizarRamoInput,
  CrearRamoInput,
  Cuota,
  DocumentoPoliza,
  EstadoCuota,
  EstadoPoliza,
  GestionCobranza,
  OrdenCartera,
  OrdenPoliza,
  RamoDetalle,
  TipoMimeDocumentoPoliza,
} from '@oasis/shared';

import type { CuotaDelPlan } from '../../domain/plan-cuotas';

import type { Poliza } from '../../domain/poliza';

export const POLIZAS_REPOSITORY = Symbol('PolizasRepositoryPort');

export interface FiltrosPolizas {
  clienteId?: string;
  aseguradoraId?: string;
  ramoId?: string;
  estado?: EstadoPoliza;
  /** D15: la búsqueda es solo por número. */
  q?: string;
  orden: OrdenPoliza;
  /** HU-67: filtro de pólizas por vencer en 30/60 días o rango explícito. */
  venceEnDias?: 30 | 60;
  venceDesde?: string;
  venceHasta?: string;
  pagina: number;
  porPagina: number;
  /** D25: las lecturas del portal cargan las cuotas no PAGADAS para calcular el avance. */
  conCuotas?: boolean;
}

/** D19: el `clienteId` viaja en el `where` de la consulta, nunca se filtra después. */
export interface OpcionesPoliza {
  clienteId?: string;
  conCuotas?: boolean;
}

export interface PaginaPolizas {
  items: Poliza[];
  total: number;
}

/** D9/HU-65: sin `estado` (nace VIGENTE) ni `numero` (se genera desde `secuencia_poliza`). */
export interface DatosCrearPoliza {
  clienteId: string;
  aseguradoraId: string;
  ramoId: string;
  primaTotal: string;
  fechaInicio: string;
  fechaFin: string;
  cobertura?: string;
  condiciones?: string;
  bienAsegurado?: string;
  beneficiarios?: string;
  deducible?: string;
  /** HU-68: enlace a la póliza origen cuando se crea por renovación. */
  polizaAnteriorId?: string;
}

/**
 * D11: el cliente no se mueve; `estado` cambia por su propio caso de uso. D17: textos en `null`
 * borran el valor guardado; ausentes no lo tocan.
 */
export type DatosActualizarPoliza = Partial<
  Omit<
    DatosCrearPoliza,
    'clienteId' | 'cobertura' | 'condiciones' | 'bienAsegurado' | 'beneficiarios' | 'deducible'
  >
> & {
  cobertura?: string | null;
  condiciones?: string | null;
  bienAsegurado?: string | null;
  beneficiarios?: string | null;
  deducible?: string | null;
};

/** Proyección del catálogo de ramos que usa el módulo. */
export interface RamoResumen {
  id: string;
  codigo: string;
  nombre: string;
}

/** HU-38: límites inclusivos de `fechaVencimiento`, ya resueltos por el caso de uso. */
export interface FiltrosCartera {
  vencimientoDesde?: string;
  vencimientoHasta?: string;
  orden?: OrdenCartera;
  clienteId?: string;
  aseguradoraId?: string;
  pagina: number;
  porPagina: number;
}

export interface DatosCrearGestionCobranza {
  cuotaId: string;
  creadoPorId: string;
  contactado: boolean;
  nota: string;
  promesaPagoFecha: string | null;
}

export interface CuotaEnCartera {
  cuotaId: string;
  numero: number;
  valor: string;
  valorPagado: string;
  fechaVencimiento: string;
  estado: Exclude<EstadoCuota, 'PAGADA'>;
  poliza: { id: string; numero: string; ramo: string; ramoCodigo: string; aseguradora: string };
  cliente: { id: string; nombre: string };
}

export interface DatosCrearDocumentoPoliza {
  polizaId: string;
  nombreOriginal: string;
  tipoMime: TipoMimeDocumentoPoliza;
  tamanoBytes: number;
  rutaAlmacen: string;
  creadoPorId: string;
}

export interface DocumentoPolizaConRuta extends DocumentoPoliza {
  rutaAlmacen: string;
}

/** HU-40: cuota pendiente o parcial de póliza vigente próxima a vencer. */
export interface CuotaPorRecordar {
  cuotaId: string;
  numeroCuota: number;
  fechaVencimiento: string;
  montoPendiente: string;
  numeroPoliza: string;
  clienteNombre: string;
  clienteEmail: string | null;
}

export interface PolizasRepositoryPort {
  crear(datos: DatosCrearPoliza): Promise<Poliza>;
  listar(filtros: FiltrosPolizas): Promise<PaginaPolizas>;
  buscarPorId(id: string, opciones?: OpcionesPoliza): Promise<Poliza | null>;
  /** Con `cuotas`, reemplaza el plan en la misma transacción (D13). */
  actualizar(id: string, datos: DatosActualizarPoliza, cuotas?: CuotaDelPlan[]): Promise<Poliza>;
  cambiarEstado(id: string, estado: EstadoPoliza): Promise<Poliza>;
  buscarClienteParaPoliza(id: string): Promise<{ activo: boolean } | null>;
  buscarAseguradoraParaPoliza(id: string): Promise<{ activo: boolean } | null>;
  existeAseguradora(id: string): Promise<boolean>;
  buscarRamoActivoPorId(id: string): Promise<RamoResumen | null>;
  listarRamosActivos(): Promise<RamoResumen[]>;
  listarRamosCatalogo(incluirInactivos: boolean): Promise<RamoDetalle[]>;
  buscarRamoPorId(id: string): Promise<RamoDetalle | null>;
  buscarRamoPorCodigoONombre(
    codigo?: string,
    nombre?: string,
    exceptoId?: string,
  ): Promise<RamoDetalle | null>;
  crearRamo(datos: CrearRamoInput): Promise<RamoDetalle>;
  actualizarRamo(id: string, datos: ActualizarRamoInput): Promise<RamoDetalle>;
  listarCuotas(polizaId: string): Promise<Cuota[]>;
  /** D11: en una transacción, solo si sigue VIGENTE y sin pagos VALIDADOS. */
  reemplazarCuotas(polizaId: string, cuotas: CuotaDelPlan[]): Promise<Cuota[]>;
  /** HU-78: en una transacción con FOR UPDATE, conserva PAGADA y aplicaciones existentes. */
  reprogramarCuotas(polizaId: string, cuotas: CuotaDelPlan[]): Promise<Cuota[]>;
  /** D16: cuotas no PAGADAS por vencimiento ascendente, en una sola consulta. */
  listarCartera(filtros: FiltrosCartera): Promise<{ items: CuotaEnCartera[]; total: number }>;
  /** D14: marca VENCIDA toda cuota PENDIENTE o PARCIAL con vencimiento anterior a `hoy`. */
  marcarCuotasVencidas(hoy: string): Promise<number>;
  /** HU-66: marca VENCIDA toda póliza VIGENTE con `fechaFin < hoy` y registra en bitácora. */
  marcarPolizasVencidas(hoy: string): Promise<number>;
  /** HU-40: lista cuotas PENDIENTE/PARCIAL de pólizas VIGENTES cuya fecha de vencimiento coincide exactamente. */
  listarCuotasPorVencerEnFecha(fechaIso: string): Promise<CuotaPorRecordar[]>;
  crearDocumento(datos: DatosCrearDocumentoPoliza): Promise<DocumentoPoliza>;
  listarDocumentosActivos(polizaId: string): Promise<DocumentoPoliza[]>;
  buscarDocumentoActivo(polizaId: string, docId: string): Promise<DocumentoPolizaConRuta | null>;
  desactivarDocumento(polizaId: string, docId: string): Promise<DocumentoPoliza | null>;
  existeCuota(cuotaId: string): Promise<boolean>;
  listarGestionesCobranza(cuotaId: string): Promise<GestionCobranza[]>;
  crearGestionCobranza(datos: DatosCrearGestionCobranza): Promise<GestionCobranza>;
}
