import type {
  ActualizarUsuarioInput,
  ContrasenaTemporal,
  CorregirCorreoInput,
  CrearUsuarioInput,
  CuentaClienteItem,
  DireccionOrden,
  ListarCuentasClienteRespuesta,
  OrdenarUsuariosPor,
  RespuestaPaginada,
  RestablecerContrasenaClienteRespuesta,
  Usuario,
  UsuarioCreado,
} from '@oasis/shared';

import { api } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface OrdenUsuarios {
  ordenarPor?: OrdenarUsuariosPor;
  direccion?: DireccionOrden;
}

export interface FiltrosCuentasCliente extends OrdenUsuarios {
  page?: number;
  pageSize?: number;
  q?: string;
  activo?: boolean;
}

export const usuariosApi = {
  listar: (page = 1, pageSize = 20, orden?: OrdenUsuarios) =>
    api.get<RespuestaPaginada<Usuario>>(`/usuarios${construirQuery({ page, pageSize, ...orden })}`),
  crear: (datos: CrearUsuarioInput) => api.post<UsuarioCreado>('/usuarios', datos),
  actualizar: (id: string, datos: ActualizarUsuarioInput) =>
    api.patch<Usuario>(`/usuarios/${id}`, datos),
  desactivar: (id: string) => api.post<Usuario>(`/usuarios/${id}/desactivar`),
  reactivar: (id: string) => api.post<Usuario>(`/usuarios/${id}/reactivar`),
  restablecerContrasena: (id: string) =>
    api.post<ContrasenaTemporal>(`/usuarios/${id}/restablecer-contrasena`),
  listarCuentasCliente: (filtros: FiltrosCuentasCliente = {}) =>
    api.get<ListarCuentasClienteRespuesta>(
      `/usuarios/clientes${construirQuery({ page: 1, pageSize: 8, ...filtros })}`,
    ),
  corregirCorreoCliente: (id: string, datos: CorregirCorreoInput) =>
    api.patch<CuentaClienteItem>(`/usuarios/clientes/${id}/correo`, datos),
  restablecerContrasenaCliente: (id: string) =>
    api.post<RestablecerContrasenaClienteRespuesta>(
      `/usuarios/clientes/${id}/restablecer-contrasena`,
    ),
  desactivarCuentaCliente: (id: string) =>
    api.post<CuentaClienteItem>(`/usuarios/clientes/${id}/desactivar`),
  reactivarCuentaCliente: (id: string) =>
    api.post<CuentaClienteItem>(`/usuarios/clientes/${id}/reactivar`),
};
