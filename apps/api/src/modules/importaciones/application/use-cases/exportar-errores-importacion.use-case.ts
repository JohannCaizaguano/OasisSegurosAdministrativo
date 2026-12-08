import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type {
  ImportacionesRepositoryPort,
  ImportacionConErrores,
} from '../ports/importaciones.repository.port';

/** HU-80: filas fallidas de una importación para descargarlas en CSV. */
export class ExportarErroresImportacionUseCase {
  constructor(private readonly importaciones: ImportacionesRepositoryPort) {}

  async ejecutar(id: string): Promise<ImportacionConErrores> {
    const importacion = await this.importaciones.buscarErrores(id);
    if (!importacion) {
      throw new NoEncontradoError('Importación', id);
    }
    return importacion;
  }
}
