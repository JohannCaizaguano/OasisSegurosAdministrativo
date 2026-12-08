import type {
  ActualizarClienteInput,
  Cliente,
  ClienteDetalle,
  CrearClienteInput,
  CrearCuentaClienteInput,
  CrearNotaClienteInput,
  CuentaClienteRespuesta,
  FiltroEstadoCliente,
  NotaCliente,
  RespuestaPaginada,
} from '@oasis/shared';

import { api, apiBlob } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface FiltrosClientes {
  q?: string;
  estado?: FiltroEstadoCliente;
  page?: number;
  pageSize?: number;
}

export const clientesApi = {
  listar: (filtros: FiltrosClientes = {}) =>
    api.get<RespuestaPaginada<Cliente>>(
      `/clientes${construirQuery({ page: 1, pageSize: 20, estado: 'ACTIVOS', ...filtros })}`,
    ),
  // D7 de S6: el detalle suma la cuenta del cliente (`null` si todavía no tiene).
  obtener: (id: string) => api.get<ClienteDetalle>(`/clientes/${id}`),
  crear: (datos: CrearClienteInput) => api.post<Cliente>('/clientes', datos),
  actualizar: (id: string, datos: ActualizarClienteInput) =>
    api.patch<Cliente>(`/clientes/${id}`, datos),
  // D6: idempotentes y no tocan la cuenta ni las sesiones del cliente.
  desactivar: (id: string) => api.post<Cliente>(`/clientes/${id}/desactivar`),
  reactivar: (id: string) => api.post<Cliente>(`/clientes/${id}/reactivar`),
  // HU-05 (D1): la contraseña temporal vuelve una sola vez en la respuesta.
  crearCuenta: (id: string, datos: CrearCuentaClienteInput) =>
    api.post<CuentaClienteRespuesta>(`/clientes/${id}/cuenta`, datos),
  listarNotas: (id: string) => api.get<NotaCliente[]>(`/clientes/${id}/notas`),
  crearNota: (id: string, datos: CrearNotaClienteInput) =>
    api.post<NotaCliente>(`/clientes/${id}/notas`, datos),
  exportarCsv: (filtros: Omit<FiltrosClientes, 'page' | 'pageSize'> = {}) =>
    apiBlob(`/clientes/exportar${construirQuery({ ...filtros })}`),
};
