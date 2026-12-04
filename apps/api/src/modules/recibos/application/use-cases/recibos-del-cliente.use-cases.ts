import type { EstadoRecibo } from '@oasis/shared';

import { NoEncontradoError, ProhibidoError } from '../../../../shared-kernel/domain-error';
import type { ReciboDelCliente, RecibosRepositoryPort } from '../ports/recibos.repository.port';

export interface PaginaRecibosDelCliente {
  items: ReciboDelCliente[];
  total: number;
}

/** D19 (HU-29): el listado de recibos del cliente autenticado; el `clienteId` va en el `where`. */
export class ListarRecibosDeClienteUseCase {
  constructor(private readonly recibos: RecibosRepositoryPort) {}

  async ejecutar(
    clienteId: string | null | undefined,
    filtros: { estado?: EstadoRecibo; pagina: number; porPagina: number },
  ): Promise<PaginaRecibosDelCliente> {
    if (!clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    return this.recibos.listarDelCliente({ ...filtros, clienteId });
  }
}

/** D19 (HU-29): el recibo de otro cliente responde 404, igual que uno inexistente. */
export class ObtenerReciboDeClienteUseCase {
  constructor(private readonly recibos: RecibosRepositoryPort) {}

  async ejecutar(id: string, clienteId: string | null | undefined): Promise<ReciboDelCliente> {
    if (!clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    const recibo = await this.recibos.buscarDelCliente(id, clienteId);
    if (!recibo) {
      throw new NoEncontradoError('Recibo', id);
    }
    return recibo;
  }
}
