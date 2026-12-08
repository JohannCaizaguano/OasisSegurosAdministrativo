import type {
  ActualizarUsuarioInput,
  ContrasenaTemporal,
  CorregirCorreoInput,
  CrearUsuarioInput,
  CuentaClienteItem,
  ListarCuentasClienteRespuesta,
  RespuestaPaginada,
  RestablecerContrasenaClienteRespuesta,
  Usuario,
  UsuarioCreado,
} from '@oasis/shared';

import { api } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export interface FiltrosCuentasCliente {
  page?: number;
  pageSize?: number;
  q?: string;
  activo?: boolean;
}

export const usuariosApi = {
  listar: (page = 1, pageSize = 20) =>
    api.get<RespuestaPaginada<Usuario>>(`/usuarios?page=${page}&pageSize=${pageSize}`),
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
