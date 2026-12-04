import type { Cuota } from '@oasis/shared';
import { aCentavos, aMonto } from '@oasis/shared';

/**
 * Prima, pagado y saldo de la cabecera del detalle. Lo pagado sale de las cuotas: por D13,
 * Σ `valorPagado` = Σ pagos VALIDADOS de la póliza. Todo en centavos enteros.
 */
export function resumirPoliza(primaTotal: string, cuotas: Pick<Cuota, 'valorPagado' | 'estado'>[]) {
  const prima = aCentavos(primaTotal);
  const pagado = cuotas.reduce((suma, cuota) => suma + aCentavos(cuota.valorPagado), 0);
  return {
    pagado: aMonto(pagado),
    saldo: aMonto(Math.max(0, prima - pagado)),
    avance: prima > 0 ? Math.min(100, Math.round((pagado / prima) * 100)) : 0,
    cuotasPagadas: cuotas.filter(({ estado }) => estado === 'PAGADA').length,
    cuotasTotal: cuotas.length,
  };
}
