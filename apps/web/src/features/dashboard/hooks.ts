import type { EstadoPago } from '@oasis/shared';
import { useQuery } from '@tanstack/react-query';

import { dashboardApi } from './api';

export function useResumenPagos() {
  return useQuery({
    queryKey: ['pagos', 'resumen'],
    queryFn: () => dashboardApi.resumenPagos(),
  });
}

export function usePorValidar() {
  return useQuery({
    queryKey: ['pagos', 'por-validar'],
    queryFn: () => dashboardApi.porValidar(),
  });
}

export function usePagosRecientes(estado: EstadoPago) {
  return useQuery({
    queryKey: ['pagos', 'recientes', estado],
    queryFn: () => dashboardApi.pagosRecientes(estado),
  });
}

export function useResumenRecibos() {
  return useQuery({
    queryKey: ['recibos', 'resumen'],
    queryFn: () => dashboardApi.resumenRecibos(),
  });
}

export function useMisPolizas() {
  return useQuery({
    queryKey: ['mis-polizas'],
    queryFn: () => dashboardApi.misPolizas(),
  });
}

export function useMisPagos() {
  return useQuery({
    queryKey: ['mis-pagos'],
    queryFn: () => dashboardApi.misPagos(),
  });
}

export function useSaldoOperadora() {
  return useQuery({
    queryKey: ['operadora', 'saldo'],
    queryFn: () => dashboardApi.saldoOperadora(),
    // El worker lo refresca cada 5 min; el panel mira cada minuto.
    refetchInterval: 60_000,
  });
}

export function useIndicadores(rango?: { desde?: string; hasta?: string }) {
  // Sin rango, todos los consumidores comparten la misma clave de caché.
  const clave = rango && (rango.desde || rango.hasta) ? rango : undefined;
  return useQuery({
    queryKey: ['indicadores', clave ?? null],
    queryFn: () => dashboardApi.indicadores(clave),
  });
}

export function useMisIndicadores() {
  return useQuery({
    queryKey: ['mis-indicadores'],
    queryFn: () => dashboardApi.misIndicadores(),
  });
}
