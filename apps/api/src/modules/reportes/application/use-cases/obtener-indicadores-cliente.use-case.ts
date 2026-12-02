import { fechaEnGuayaquil, type IndicadoresCliente } from '@oasis/shared';

import { ProhibidoError } from '../../../../shared-kernel/domain-error';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { IndicadoresRepositoryPort } from '../ports/indicadores.repository.port';

export class ObtenerIndicadoresClienteUseCase {
  constructor(
    private readonly indicadores: IndicadoresRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  ejecutar(clienteId: string | null | undefined): Promise<IndicadoresCliente> {
    if (!clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    return this.indicadores.indicadoresCliente(clienteId, fechaEnGuayaquil(this.clock.ahora()));
  }
}
