import type { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';

/** D12: el listado va por vencimiento; el controlador marca las que están por vencer. */
export class ListarSolicitudesUseCase {
  constructor(private readonly solicitudes: SolicitudesTitularRepositoryPort) {}

  ejecutar(): Promise<SolicitudTitular[]> {
    return this.solicitudes.listar();
  }
}
