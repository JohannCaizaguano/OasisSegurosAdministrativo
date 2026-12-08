import type { EstadoRecibo } from '@oasis/shared';

import type {
  FiltrosRecibos,
  PaginaRecibos,
  RecibosRepositoryPort,
} from '../ports/recibos.repository.port';

export type FiltrosListarRecibos = Omit<FiltrosRecibos, 'estado' | 'estados'> & {
  estado?: EstadoRecibo;
  estados?: EstadoRecibo[];
};

/** HU-10 (D19): lista del personal; `estados` permite la vista «En proceso» en una sola consulta. */
export class ListarRecibosUseCase {
  constructor(private readonly recibos: RecibosRepositoryPort) {}

  ejecutar(filtros: FiltrosListarRecibos): Promise<PaginaRecibos> {
    const { estado, estados, ...resto } = filtros;
    const unicos = [...new Set<EstadoRecibo>([...(estado ? [estado] : []), ...(estados ?? [])])];
    return this.recibos.listar(unicos.length > 0 ? { ...resto, estados: unicos } : resto);
  }
}
