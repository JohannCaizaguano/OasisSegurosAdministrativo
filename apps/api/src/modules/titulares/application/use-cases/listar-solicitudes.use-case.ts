import type { SolicitudTitular } from '../../domain/solicitud-titular';
import type {
  FiltrosSolicitudes,
  SolicitudesTitularRepositoryPort,
} from '../ports/solicitudes-titular.repository.port';

/**
 * D12 y HU-81: el listado va por vencimiento; el controlador marca las que están por vencer.
 * HU-84: con `clienteId`, el CLIENTE solo ve lo suyo (RN-07).
 */
export class ListarSolicitudesUseCase {
  constructor(private readonly solicitudes: SolicitudesTitularRepositoryPort) {}

  ejecutar(filtros: FiltrosSolicitudes): Promise<{ items: SolicitudTitular[]; total: number }> {
    return this.solicitudes.listar(filtros);
  }
}
