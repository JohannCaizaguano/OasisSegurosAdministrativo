import type {
  EstadoPago,
  IndicadoresCliente,
  IndicadoresPersonal,
  Pago,
  PagoCliente,
  Poliza,
  ReciboResumen,
  RespuestaPaginada,
  SaldoOperadora,
} from '@oasis/shared';

import { api } from '@/lib/api-client';
import { construirQuery } from '@/lib/utils';

export const dashboardApi = {
  /** Últimos pagos y recibos: resumen operativo para ADMIN y OPERADOR. */
  resumenPagos: () => api.get<RespuestaPaginada<Pago>>('/pagos?page=1&pageSize=5'),
  /** Solo interesa `meta.total`: la cifra «Por validar» del inicio (The Task First Rule). */
  porValidar: () => api.get<RespuestaPaginada<Pago>>('/pagos?estado=REGISTRADO&page=1&pageSize=1'),
  /** Últimos pagos de un estado: alimentan la actividad reciente del inicio. */
  pagosRecientes: (estado: EstadoPago) =>
    api.get<RespuestaPaginada<Pago>>(`/pagos?estado=${estado}&page=1&pageSize=6`),
  resumenRecibos: () => api.get<RespuestaPaginada<ReciboResumen>>('/recibos?page=1&pageSize=5'),
  /** HU-42: lo publica el worker en Redis; solo ADMIN. */
  saldoOperadora: () => api.get<SaldoOperadora>('/operadora/saldo'),
  /** HU-30: el panel del personal en una sola consulta, opcionalmente por rango de fechas. */
  indicadores: (rango?: { desde?: string; hasta?: string }) =>
    api.get<IndicadoresPersonal>(`/indicadores${construirQuery(rango ?? {})}`),
  /** Avance de las pólizas propias y pagos por mes (rol CLIENTE). */
  misIndicadores: () => api.get<IndicadoresCliente>('/mis-indicadores'),
  /** Datos propios del asegurado (rol CLIENTE). */
  misPolizas: () => api.get<RespuestaPaginada<Poliza>>('/mis-polizas?page=1&pageSize=20'),
  misPagos: () => api.get<RespuestaPaginada<PagoCliente>>('/mis-pagos?page=1&pageSize=20'),
};
