import { NoEncontradoError, ProhibidoError } from '../../../../shared-kernel/domain-error';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import type { DetallePago } from '../ports/pagos.repository.port';

/**
 * D19 (HU-29): el detalle de un pago en el portal. El `clienteId` viaja en el `where` y el pago
 * de otro cliente responde igual que uno inexistente.
 */
export class ObtenerPagoDeClienteUseCase {
  constructor(private readonly pagos: PagosRepositoryPort) {}

  async ejecutar(id: string, clienteId: string | null | undefined): Promise<DetallePago> {
    if (!clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    const detalle = await this.pagos.buscarDetalle(id, clienteId);
    if (!detalle) {
      throw new NoEncontradoError('Pago', id);
    }
    return detalle;
  }
}
