import type { EstadoCuota } from '@oasis/shared';
import { aCentavos, aMonto } from '@oasis/shared';

/** D25: la cuota que el cliente pagará después y la más antigua que ya venció. */
export interface CuotaProxima {
  numero: number;
  valor: string;
  fechaVencimiento: string;
}

export interface CuotaVencida {
  numero: number;
  pendiente: string;
  fechaVencimiento: string;
}

export interface CuotaConEstado {
  numero: number;
  valor: string;
  valorPagado: string;
  fechaVencimiento: string;
  estado: EstadoCuota;
}

/** Por fecha y, a igualdad, por número: el orden del plan. */
function ordenar(cuotas: readonly CuotaConEstado[]): CuotaConEstado[] {
  return [...cuotas].sort(
    (a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento) || a.numero - b.numero,
  );
}

/**
 * D25: la próxima cuota es la primera no PAGADA que todavía no vence. Se decide por la fecha y no
 * por el estado, para no depender de que el cron de vencimientos haya corrido.
 */
export function proximaCuotaDe(
  cuotas: readonly CuotaConEstado[],
  hoy: string,
): CuotaProxima | null {
  const pendiente = ordenar(cuotas).find(
    (cuota) => cuota.estado !== 'PAGADA' && cuota.fechaVencimiento >= hoy,
  );
  return pendiente
    ? {
        numero: pendiente.numero,
        valor: pendiente.valor,
        fechaVencimiento: pendiente.fechaVencimiento,
      }
    : null;
}

/** D25: la cuota vencida es la más antigua no PAGADA con su fecha ya pasada. */
export function cuotaVencidaDe(
  cuotas: readonly CuotaConEstado[],
  hoy: string,
): CuotaVencida | null {
  const vencida = ordenar(cuotas).find(
    (cuota) => cuota.estado !== 'PAGADA' && cuota.fechaVencimiento < hoy,
  );
  return vencida
    ? {
        numero: vencida.numero,
        pendiente: aMonto(aCentavos(vencida.valor) - aCentavos(vencida.valorPagado)),
        fechaVencimiento: vencida.fechaVencimiento,
      }
    : null;
}
