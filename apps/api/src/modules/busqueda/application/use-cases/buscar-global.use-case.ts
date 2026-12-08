import type { BusquedaGlobalRespuesta, Rol } from '@oasis/shared';
import { normalizarBusqueda } from '@oasis/shared';

import type { BusquedaRepositoryPort } from '../ports/busqueda.repository.port';

export interface ContextoBusqueda {
  rol: Rol;
  clienteId?: string | null;
}

const VACIA: BusquedaGlobalRespuesta = { clientes: [], polizas: [], recibos: [] };

/** HU-57: buscador global; el CLIENTE solo ve lo suyo (RN-07). */
export class BuscarGlobalUseCase {
  constructor(private readonly busqueda: BusquedaRepositoryPort) {}

  ejecutar(termino: string, contexto: ContextoBusqueda): Promise<BusquedaGlobalRespuesta> {
    const normalizado = normalizarBusqueda(termino);
    if (contexto.rol === 'CLIENTE') {
      if (!contexto.clienteId) {
        // Sin cliente asociado no hay nada que pueda ver: no se consulta.
        return Promise.resolve(VACIA);
      }
      return this.busqueda.buscar(normalizado, { clienteId: contexto.clienteId });
    }
    return this.busqueda.buscar(normalizado, { clienteId: undefined });
  }
}
