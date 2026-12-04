import { fechaEnGuayaquil, type IndicadoresPersonal } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { IndicadoresRepositoryPort } from '../ports/indicadores.repository.port';

export class ObtenerIndicadoresPersonalUseCase {
  constructor(
    private readonly indicadores: IndicadoresRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(): Promise<IndicadoresPersonal> {
    const ahora = this.clock.ahora();
    const datos = await this.indicadores.indicadoresPersonal(fechaEnGuayaquil(ahora));
    return { generadoEn: ahora.toISOString(), ...datos };
  }
}
