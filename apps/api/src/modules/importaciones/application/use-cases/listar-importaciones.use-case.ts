import type { ImportacionResumen } from '@oasis/shared';

import type {
  FiltrosImportaciones,
  ImportacionesRepositoryPort,
} from '../ports/importaciones.repository.port';

/** HU-80: historial de importaciones, lo más reciente primero. */
export class ListarImportacionesUseCase {
  constructor(private readonly importaciones: ImportacionesRepositoryPort) {}

  ejecutar(filtros: FiltrosImportaciones): Promise<{ items: ImportacionResumen[]; total: number }> {
    return this.importaciones.listar(filtros);
  }
}
