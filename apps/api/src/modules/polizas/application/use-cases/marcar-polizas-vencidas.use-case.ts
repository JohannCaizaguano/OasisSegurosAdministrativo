import { fechaEnGuayaquil } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';

export interface ResultadoVencimientoPolizas {
  actualizadas: number;
  duracionMs: number;
}

/**
 * HU-66: marca VENCIDA toda póliza VIGENTE cuya `fechaFin` es anterior a hoy (Guayaquil) y deja
 * un registro automático en `bitacora_auditoria`. Idempotente.
 */
export class MarcarPolizasVencidasUseCase {
  constructor(
    private readonly polizas: PolizasRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(): Promise<ResultadoVencimientoPolizas> {
    const inicio = this.clock.ahora();
    const actualizadas = await this.polizas.marcarPolizasVencidas(fechaEnGuayaquil(inicio));
    return { actualizadas, duracionMs: this.clock.ahora().getTime() - inicio.getTime() };
  }
}
