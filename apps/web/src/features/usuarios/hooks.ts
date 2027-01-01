import type { ActualizarUsuarioInput, CorregirCorreoInput, CrearUsuarioInput } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { usuariosApi, type FiltrosCuentasCliente, type OrdenUsuarios } from './api';

export function useUsuarios(pagina: number, orden?: OrdenUsuarios) {
  return useQuery({
    queryKey: ['usuarios', pagina, orden?.ordenarPor ?? null, orden?.direccion ?? null],
    queryFn: () => usuariosApi.listar(pagina, 8, orden),
  });
}

export function useCuentasCliente(filtros: FiltrosCuentasCliente, habilitada = true) {
  return useQuery({
    queryKey: ['usuarios', 'clientes', filtros],
    queryFn: () => usuariosApi.listarCuentasCliente(filtros),
    enabled: habilitada,
    placeholderData: (anterior) => anterior,
  });
}

export function useCorregirCorreoCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: CorregirCorreoInput }) =>
      usuariosApi.corregirCorreoCliente(id, datos),
    onSuccess: () => {
      toast.success('Correo actualizado; se cerraron sus sesiones');
      void queryClient.invalidateQueries({ queryKey: ['usuarios', 'clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useRestablecerContrasenaCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usuariosApi.restablecerContrasenaCliente(id),
    onSuccess: () => {
      toast.success('Contraseña temporal generada; se cerraron sus sesiones');
      void queryClient.invalidateQueries({ queryKey: ['usuarios', 'clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useDesactivarCuentaCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usuariosApi.desactivarCuentaCliente(id),
    onSuccess: () => {
      toast.success('Cuenta de cliente desactivada; se cerraron sus sesiones');
      void queryClient.invalidateQueries({ queryKey: ['usuarios', 'clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useReactivarCuentaCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usuariosApi.reactivarCuentaCliente(id),
    onSuccess: () => {
      toast.success('Cuenta de cliente reactivada');
      void queryClient.invalidateQueries({ queryKey: ['usuarios', 'clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

export function useCrearUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearUsuarioInput) => usuariosApi.crear(datos),
    onSuccess: () => {
      toast.success('Usuario creado');
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });
}

export function useEditarUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarUsuarioInput }) =>
      usuariosApi.actualizar(id, datos),
    onSuccess: () => {
      toast.success('Usuario actualizado');
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });
}

export function useDesactivarUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usuariosApi.desactivar(id),
    onSuccess: () => {
      toast.success('Usuario desactivado; se cerraron sus sesiones');
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });
}

export function useReactivarUsuario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usuariosApi.reactivar(id),
    onSuccess: () => {
      toast.success('Usuario reactivado');
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });
}

export function useRestablecerContrasena() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usuariosApi.restablecerContrasena(id),
    onSuccess: () => {
      toast.success('Contraseña restablecida; se cerraron sus sesiones');
      void queryClient.invalidateQueries({ queryKey: ['usuarios'] });
    },
  });
}
