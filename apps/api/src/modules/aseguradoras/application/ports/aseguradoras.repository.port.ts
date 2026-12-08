import type { Aseguradora } from '../../domain/aseguradora';

export const ASEGURADORAS_REPOSITORY = Symbol('AseguradorasRepositoryPort');

export interface FiltrosAseguradoras {
  q?: string;
  incluirInactivas?: boolean;
  pagina: number;
  porPagina: number;
}

export interface ResumenCarteraAseguradora {
  totalPolizas: number;
  polizasVigentes: number;
  primaVigenteTotal: string;
  carteraVencidaTotal: string;
}

export interface PaginaAseguradoras {
  items: Aseguradora[];
  total: number;
}

export interface DatosCrearAseguradora {
  nombre: string;
  ruc: string;
}

export type DatosActualizarAseguradora = Partial<DatosCrearAseguradora>;

export interface AseguradorasRepositoryPort {
  crear(datos: DatosCrearAseguradora): Promise<Aseguradora>;
  listar(filtros: FiltrosAseguradoras): Promise<PaginaAseguradoras>;
  buscarPorId(id: string): Promise<Aseguradora | null>;
  actualizar(id: string, datos: DatosActualizarAseguradora): Promise<Aseguradora>;
  cambiarEstado(id: string, activo: boolean): Promise<Aseguradora>;
  resumenCartera(id: string): Promise<ResumenCarteraAseguradora>;
  existeRuc(ruc: string, exceptoId?: string): Promise<boolean>;
}
