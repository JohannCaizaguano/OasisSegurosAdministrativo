import type { EstadoRecibo } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { recibosApi, type FiltrosRecibos } from './api';

/** D9: el estado se vuelve a pedir cada 10 s solo mientras el registro está en curso. */
const SONDEO_MS = 10_000;

function enCurso(estado: EstadoRecibo | undefined): boolean {
  return estado === 'PENDIENTE_ANCLAJE' || estado === 'ENVIADO';
}

/** `sondeo` se apaga en las consultas que solo leen `meta.total` (las cifras de la franja). */
export function useRecibos(filtros: FiltrosRecibos, sondeo = true) {
  return useQuery({
    queryKey: ['recibos', filtros],
    queryFn: () => recibosApi.listar(filtros),
    placeholderData: (anterior) => anterior,
    refetchInterval: (consulta) =>
      sondeo && consulta.state.data?.data.some((recibo) => enCurso(recibo.estado))
        ? SONDEO_MS
        : false,
  });
}

export function useRecibo(id: string | undefined) {
  return useQuery({
    queryKey: ['recibo', id],
    queryFn: () => recibosApi.obtener(id as string),
    enabled: !!id,
    refetchInterval: (consulta) => (enCurso(consulta.state.data?.estado) ? SONDEO_MS : false),
  });
}

/** D8: la misma hoja para el personal y para el cliente; cambia solo la fuente. */
export function useReciboImprimible(id: string | undefined, esCliente: boolean) {
  return useQuery({
    queryKey: ['recibo', id, 'imprimible', esCliente],
    queryFn: () =>
      esCliente ? recibosApi.miImprimible(id as string) : recibosApi.imprimible(id as string),
    enabled: !!id,
  });
}

export function useAnularRecibo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motivo }: { id: string; motivo: string }) =>
      recibosApi.anular(id, { confirmado: true, motivo }),
    onSuccess: (recibo) => {
      toast.success(`Recibo ${recibo.codigo} anulado`, {
        description: 'El pago dejó de contar para el saldo de la póliza.',
      });
      for (const clave of [
        ['recibos'],
        ['recibo'],
        ['pagos'],
        ['pago'],
        ['polizas'],
        ['poliza'],
        ['mis-polizas'],
        ['mis-pagos'],
        ['mis-recibos'],
        ['indicadores'],
        ['mis-indicadores'],
        ['portal'],
      ]) {
        void queryClient.invalidateQueries({ queryKey: clave });
      }
    },
  });
}

export function useQuienAnulo(id: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['recibo', id, 'anulacion'],
    queryFn: () => recibosApi.quienAnulo(id),
    enabled: habilitado,
  });
}

export function useUltimoReintento(id: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['recibo', id, 'ultimo-reintento'],
    queryFn: () => recibosApi.ultimoReintento(id),
    enabled: habilitado,
  });
}

export function useReenviarCorreoRecibo() {
  return useMutation({
    mutationFn: (id: string) => recibosApi.reenviarCorreo(id),
    onSuccess: (respuesta) => {
      if (respuesta.correoEnviado) {
        toast.success('Correo del recibo reenviado al cliente');
      } else {
        toast.error('No fue posible encolar el correo del recibo');
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible reenviar el correo del recibo',
      );
    },
  });
}

export function useDescargarReciboPdf(esCliente = false) {
  return useMutation({
    mutationFn: ({ id }: { id: string; codigo?: string }) =>
      esCliente ? recibosApi.descargarMiPdf(id) : recibosApi.descargarPdf(id),
    onSuccess: ({ contenido, nombre }, { codigo }) => {
      descargarBlob(contenido, nombre ?? `recibo-${codigo ?? 'oasis'}.pdf`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible descargar el recibo en PDF',
      );
    },
  });
}

export function useReintentarRecibo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => recibosApi.reintentar(id),
    onSuccess: (recibo) => {
      toast.success(`Recibo ${recibo.codigo} enviado de nuevo`, {
        description: 'Se está registrando para que pueda verificarse.',
      });
      void queryClient.invalidateQueries({ queryKey: ['recibo', recibo.id] });
      void queryClient.invalidateQueries({ queryKey: ['recibos'] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible reintentar el recibo',
      );
    },
  });
}
