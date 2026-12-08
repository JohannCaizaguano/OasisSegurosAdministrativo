import type { FilaConciliacionAseguradora } from '@oasis/shared';

export const REPORTES_REPOSITORY_PORT = Symbol('ReportesRepositoryPort');

export interface AseguradoraResumenReporte {
  id: string;
  nombre: string;
  ruc: string;
}

export interface CuotaVencidaCruda {
  cuotaId: string;
  polizaId: string;
  numeroPoliza: string;
  aseguradoraId: string;
  aseguradoraNombre: string;
  clienteId: string;
  clienteNombre: string;
  numeroCuota: number;
  fechaVencimiento: string;
  valor: string;
  valorPagado: string;
}

export interface ReportesRepositoryPort {
  buscarAseguradoraResumen(id: string): Promise<AseguradoraResumenReporte | null>;
  listarPagosConciliacion(filtros: {
    aseguradoraId: string;
    desde: string;
    hasta: string;
  }): Promise<FilaConciliacionAseguradora[]>;
  listarCuotasVencidas(filtros: {
    aseguradoraId?: string;
    clienteId?: string;
    hoy: string;
  }): Promise<CuotaVencidaCruda[]>;
}
