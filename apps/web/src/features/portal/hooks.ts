import type { ActualizarMiContactoClienteInput, CrearMiSolicitudClienteInput } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { portalApi } from './api';

export function useMisPolizasPortal(pagina: number) {
  return useQuery({
    queryKey: ['portal', 'polizas', pagina],
    queryFn: () => portalApi.polizas(pagina),
    placeholderData: (anterior) => anterior,
  });
}

export function useMiPolizaPortal(id: string | undefined) {
  return useQuery({
    queryKey: ['portal', 'poliza', id],
    queryFn: () => portalApi.poliza(id as string),
    enabled: !!id,
  });
}

export function useMisRecibosPortal(pagina: number) {
  return useQuery({
    queryKey: ['portal', 'recibos', pagina],
    queryFn: () => portalApi.recibos(pagina),
    placeholderData: (anterior) => anterior,
  });
}

export function useMisPagosPortal(pagina: number) {
  return useQuery({
    queryKey: ['portal', 'pagos', pagina],
    queryFn: () => portalApi.misPagos(pagina),
    placeholderData: (anterior) => anterior,
  });
}

export function useMiPagoPortal(id: string | undefined) {
  return useQuery({
    queryKey: ['portal', 'pago', id],
    queryFn: () => portalApi.miPago(id as string),
    enabled: !!id,
  });
}

export function useMisSolicitudesPortal(pagina: number) {
  return useQuery({
    queryKey: ['portal', 'solicitudes', pagina],
    queryFn: () => portalApi.misSolicitudes(pagina),
    placeholderData: (anterior) => anterior,
  });
}

export function useCrearMiSolicitudPortal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearMiSolicitudClienteInput) => portalApi.crearMiSolicitud(datos),
    onSuccess: () => {
      toast.success('Solicitud enviada', {
        description: 'Oasis Seguros la responderá en un plazo de hasta 10 días.',
      });
      void queryClient.invalidateQueries({ queryKey: ['portal', 'solicitudes'] });
      void queryClient.invalidateQueries({ queryKey: ['solicitudes-titular'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No fue posible enviar la solicitud');
    },
  });
}

export function useReportarPagoPortal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: FormData) => portalApi.reportarPago(datos),
    onSuccess: () => {
      toast.success('Pago reportado', {
        description: 'Oasis Seguros revisará su comprobante y validará el pago.',
      });
      void queryClient.invalidateQueries({ queryKey: ['mis-pagos'] });
      void queryClient.invalidateQueries({ queryKey: ['mis-indicadores'] });
      void queryClient.invalidateQueries({ queryKey: ['portal'] });
    },
  });
}

export function useActualizarMiContactoPortal() {
  const actualizarUsuario = useAuthStore((estado) => estado.actualizarUsuario);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: ActualizarMiContactoClienteInput) => portalApi.actualizarMiPerfil(datos),
    onSuccess: (respuesta) => {
      if (respuesta?.email) {
        actualizarUsuario({ email: respuesta.email });
      }
      toast.success('Datos de contacto actualizados');
      void queryClient.invalidateQueries({ queryKey: ['sesion'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}
