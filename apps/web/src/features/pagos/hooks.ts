import type {
  ActualizarPagoInput,
  CrearPagoInput,
  RechazarPagoInput,
  ValidarPagoInput,
  ValidarPagosLoteInput,
} from '@oasis/shared';
import { fechaEnGuayaquil } from '@oasis/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { useCuotas } from '@/features/polizas/hooks';
import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';

import { pagosApi, type FiltrosExportarPagos, type FiltrosPagos } from './api';
import { vistaPreviaAplicacion, type VistaPrevia } from './vista-previa';

export function usePagos(filtros: FiltrosPagos) {
  return useQuery({
    queryKey: ['pagos', filtros],
    queryFn: () => pagosApi.listar(filtros),
    placeholderData: (anterior) => anterior,
  });
}

export function usePago(id: string | undefined) {
  return useQuery({
    queryKey: ['pagos', 'detalle', id],
    queryFn: () => pagosApi.obtener(id as string),
    enabled: !!id,
  });
}

/** D26 c: sin sondeo; registrar, validar y rechazar invalidan `['pagos']` y la refrescan. */
export function usePagosPorValidar(habilitada: boolean) {
  return useQuery({
    queryKey: ['pagos', 'por-validar'],
    queryFn: () => pagosApi.porValidar(),
    enabled: habilitada,
    staleTime: 30_000,
  });
}

export function useCrearPago({ silencioso = false }: { silencioso?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: CrearPagoInput) => pagosApi.crear(datos),
    onSuccess: (pago) => {
      if (!silencioso) {
        toast.success(pago.referencia ? `Pago ${pago.referencia} registrado` : 'Pago registrado');
      }
      void queryClient.invalidateQueries({ queryKey: ['pagos'] });
      void queryClient.invalidateQueries({ queryKey: ['indicadores'] });
    },
  });
}

export function useValidarPago() {
  const queryClient = useQueryClient();
  const navegar = useNavigate();
  return useMutation({
    mutationFn: ({ id, entrada }: { id: string; entrada: ValidarPagoInput }) =>
      pagosApi.validar(id, entrada),
    onSuccess: (respuesta) => {
      toast.success(`Recibo ${respuesta.recibo.codigo} emitido`, {
        description: 'El recibo se está registrando para que pueda verificarse.',
        action: { label: 'Ver recibo', onClick: () => navegar(`/recibos/${respuesta.recibo.id}`) },
      });
      void queryClient.invalidateQueries({ queryKey: ['pagos'] });
      void queryClient.invalidateQueries({ queryKey: ['indicadores'] });
      void queryClient.invalidateQueries({ queryKey: ['recibos'] });
      // HU-36: validar aplica el pago a las cuotas de la póliza y cambia la cartera.
      void queryClient.invalidateQueries({ queryKey: ['polizas'] });
      void queryClient.invalidateQueries({ queryKey: ['cartera'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No fue posible validar el pago');
    },
  });
}

export function useValidarPagosLote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: ValidarPagosLoteInput) => pagosApi.validarLote(entrada),
    onSuccess: (respuesta) => {
      if (respuesta.validados.length > 0 && respuesta.fallidos.length === 0) {
        toast.success(
          respuesta.validados.length === 1
            ? '1 pago validado y recibo emitido'
            : `${respuesta.validados.length} pagos validados y recibos emitidos`,
        );
      } else if (respuesta.validados.length > 0) {
        toast.success(
          `${respuesta.validados.length} validados · ${respuesta.fallidos.length} con error`,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['pagos'] });
      void queryClient.invalidateQueries({ queryKey: ['indicadores'] });
      void queryClient.invalidateQueries({ queryKey: ['recibos'] });
      void queryClient.invalidateQueries({ queryKey: ['polizas'] });
      void queryClient.invalidateQueries({ queryKey: ['cartera'] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible validar los pagos en lote',
      );
    },
  });
}

export function useRechazarPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, entrada }: { id: string; entrada: RechazarPagoInput }) =>
      pagosApi.rechazar(id, entrada),
    onSuccess: (pago) => {
      toast.success(`Pago ${pago.referencia ?? pago.id.slice(0, 8)} rechazado`);
      void queryClient.invalidateQueries({ queryKey: ['pagos'] });
      void queryClient.invalidateQueries({ queryKey: ['indicadores'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No fue posible rechazar el pago');
    },
  });
}

export function useActualizarPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: ActualizarPagoInput }) =>
      pagosApi.actualizar(id, datos),
    onSuccess: (pago) => {
      toast.success(pago.referencia ? `Pago ${pago.referencia} actualizado` : 'Pago actualizado');
      void queryClient.invalidateQueries({ queryKey: ['pagos'] });
      void queryClient.invalidateQueries({ queryKey: ['indicadores'] });
    },
  });
}

export function useMetodosPagoActivos(habilitado = true) {
  return useQuery({
    queryKey: ['metodos-pago', 'activos'],
    queryFn: () => pagosApi.listarMetodosActivos(),
    enabled: habilitado,
    staleTime: 5 * 60_000,
  });
}

export function useDescargarComprobantePago() {
  return useMutation({
    mutationFn: (id: string) => pagosApi.descargarComprobante(id),
    onSuccess: ({ contenido, nombre }, id) => {
      descargarBlob(contenido, nombre ?? `comprobante-${id.slice(0, 8)}.pdf`);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible abrir el comprobante',
      );
    },
  });
}

export function useExportarPagosCsv() {
  return useMutation({
    mutationFn: (filtros: FiltrosExportarPagos) => pagosApi.exportarCsv(filtros),
    onSuccess: ({ contenido, nombre }) => {
      descargarBlob(contenido, nombre ?? 'pagos.csv');
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'No fue posible exportar los pagos');
    },
  });
}

/** D24: lo que el pago haría con las cuotas de la póliza; `null` mientras falten datos. */
export function useVistaPrevia(polizaId: string | undefined, monto: string): VistaPrevia | null {
  const cuotas = useCuotas(polizaId || undefined);
  return cuotas.data
    ? vistaPreviaAplicacion(cuotas.data, monto, fechaEnGuayaquil(new Date()))
    : null;
}
