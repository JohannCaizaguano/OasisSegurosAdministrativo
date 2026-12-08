import type {
  ActualizarMetodoPagoInput,
  ActualizarRamoInput,
  CrearMetodoPagoInput,
  CrearRamoInput,
} from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { catalogosApi } from './api';

export function useRamosAdmin() {
  return useQuery({
    queryKey: ['catalogos', 'ramos'],
    queryFn: () => catalogosApi.listarRamos(),
  });
}

export function useMetodosPagoAdmin() {
  return useQuery({
    queryKey: ['catalogos', 'metodos-pago'],
    queryFn: () => catalogosApi.listarMetodosPago(),
  });
}

function invalidarRamos(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['catalogos', 'ramos'] });
  void queryClient.invalidateQueries({ queryKey: ['ramos'] });
}

function invalidarMetodos(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ['catalogos', 'metodos-pago'] });
  void queryClient.invalidateQueries({ queryKey: ['metodos-pago'] });
}

export function useCrearRamo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearRamoInput) => catalogosApi.crearRamo(datos),
    onSuccess: () => {
      toast.success('Ramo creado');
      invalidarRamos(queryClient);
    },
  });
}

export function useActualizarRamo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarRamoInput }) =>
      catalogosApi.actualizarRamo(id, datos),
    onSuccess: () => {
      toast.success('Ramo actualizado');
      invalidarRamos(queryClient);
    },
  });
}

export function useDesactivarRamo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => catalogosApi.desactivarRamo(id),
    onSuccess: () => {
      toast.success('Ramo desactivado');
      invalidarRamos(queryClient);
    },
  });
}

export function useReactivarRamo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => catalogosApi.reactivarRamo(id),
    onSuccess: () => {
      toast.success('Ramo reactivado');
      invalidarRamos(queryClient);
    },
  });
}

export function useCrearMetodoPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearMetodoPagoInput) => catalogosApi.crearMetodoPago(datos),
    onSuccess: () => {
      toast.success('Método de pago creado');
      invalidarMetodos(queryClient);
    },
  });
}

export function useActualizarMetodoPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarMetodoPagoInput }) =>
      catalogosApi.actualizarMetodoPago(id, datos),
    onSuccess: () => {
      toast.success('Método de pago actualizado');
      invalidarMetodos(queryClient);
    },
  });
}

export function useDesactivarMetodoPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => catalogosApi.desactivarMetodoPago(id),
    onSuccess: () => {
      toast.success('Método de pago desactivado');
      invalidarMetodos(queryClient);
    },
  });
}

export function useReactivarMetodoPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => catalogosApi.reactivarMetodoPago(id),
    onSuccess: () => {
      toast.success('Método de pago reactivado');
      invalidarMetodos(queryClient);
    },
  });
}
