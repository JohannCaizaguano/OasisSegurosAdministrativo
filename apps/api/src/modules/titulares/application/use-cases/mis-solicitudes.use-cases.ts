import type { CrearMiSolicitudClienteInput, ListarSolicitudesTitularQuery } from '@oasis/shared';

import { ProhibidoError } from '../../../../shared-kernel/domain-error';
import type { SolicitudTitular } from '../../domain/solicitud-titular';
import type { ListarSolicitudesUseCase } from './listar-solicitudes.use-case';
import type { RegistrarSolicitudUseCase } from './registrar-solicitud.use-case';

/** RN-07: la cuenta del CLIENTE siempre está atada a su propio cliente. */
function exigirCliente(clienteId: string | null | undefined): string {
  if (!clienteId) {
    throw new ProhibidoError('La cuenta no está asociada a un cliente');
  }
  return clienteId;
}

/** HU-84: el cliente registra su propia solicitud desde el portal. */
export class RegistrarMiSolicitudUseCase {
  constructor(private readonly registrar: RegistrarSolicitudUseCase) {}

  async ejecutar(
    clienteId: string | null | undefined,
    datos: CrearMiSolicitudClienteInput,
  ): Promise<SolicitudTitular> {
    return this.registrar.ejecutar({
      clienteId: exigirCliente(clienteId),
      tipo: datos.tipo,
      detalle: datos.detalle,
    });
  }
}

/** HU-84: el cliente solo ve sus propias solicitudes (RN-07). */
export class ListarMisSolicitudesUseCase {
  constructor(private readonly listarSolicitudes: ListarSolicitudesUseCase) {}

  async ejecutar(
    clienteId: string | null | undefined,
    query: ListarSolicitudesTitularQuery,
  ): Promise<{ items: SolicitudTitular[]; total: number }> {
    return this.listarSolicitudes.ejecutar({
      clienteId: exigirCliente(clienteId),
      tipo: query.tipo,
      estado: query.estado,
      q: query.q,
      pagina: query.page,
      porPagina: query.pageSize,
    });
  }
}
