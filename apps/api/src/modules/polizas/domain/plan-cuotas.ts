import {
  aCentavos,
  MAX_CUOTAS_PLAN,
  proponerPlanCuotas,
  sumarMontos,
  type EstadoCuota,
} from '@oasis/shared';

import {
  cuotaConAplicacionesNoEliminable,
  cuotaYaPagada,
  maximoCuotasExcedido,
  numeracionReprogramacionInvalida,
  planFueraDeVigencia,
  planNoCuadra,
  valorMenorAPagado,
} from './errores';

export interface CuotaDelPlan {
  numero: number;
  valor: string;
  fechaVencimiento: string;
}

interface VigenciaYPrima {
  primaTotal: string;
  fechaInicio: string;
  fechaFin: string;
}

/** Plan de cuotas de una póliza (ADR-020). Toda la aritmética va en centavos. */
export class PlanCuotas {
  private constructor(readonly cuotas: readonly CuotaDelPlan[]) {}

  static de(cuotas: readonly CuotaDelPlan[]): PlanCuotas {
    return new PlanCuotas(
      cuotas.map(({ numero, valor, fechaVencimiento }) => ({ numero, valor, fechaVencimiento })),
    );
  }

  /** D11: la suma es la prima (RN-15) y cada vencimiento cae dentro de la vigencia. */
  validarContra(poliza: VigenciaYPrima): void {
    const suma = sumarMontos(this.cuotas.map((c) => c.valor));
    if (aCentavos(suma) !== aCentavos(poliza.primaTotal)) {
      throw planNoCuadra(suma, sumarMontos([poliza.primaTotal]));
    }
    const fuera = this.cuotas.findIndex(
      (c) => c.fechaVencimiento < poliza.fechaInicio || c.fechaVencimiento > poliza.fechaFin,
    );
    if (fuera >= 0) {
      throw planFueraDeVigencia(fuera);
    }
  }

  /**
   * D13: con una cuota, la cuota toma la prima y vence al inicio (pago único); con N, los valores
   * se recalculan con la propuesta mensual y las fechas se conservan.
   */
  recalcularParaPrima(primaNueva: string, fechaInicio: string): PlanCuotas {
    if (this.cuotas.length === 1) {
      return new PlanCuotas([
        { numero: 1, valor: sumarMontos([primaNueva]), fechaVencimiento: fechaInicio },
      ]);
    }
    const valores = proponerPlanCuotas(primaNueva, this.cuotas.length, fechaInicio);
    return new PlanCuotas(this.cuotas.map((c, i) => ({ ...c, valor: valores[i].valor })));
  }
}

export interface CuotaActualParaReprogramar {
  numero: number;
  valor: string;
  valorPagado: string;
  estado: EstadoCuota;
  tieneAplicaciones: boolean;
}

/**
 * HU-78: valida la reprogramación de cuotas no pagadas conservando intactas las `PAGADA` y las
 * aplicaciones existentes, exigiendo suma total = `primaTotal` (RN-15), `valor >= valorPagado`
 * y fechas dentro de la vigencia de la póliza.
 */
export function validarReprogramacionCuotas(
  poliza: VigenciaYPrima,
  actuales: readonly CuotaActualParaReprogramar[],
  reprogramadas: readonly CuotaDelPlan[],
): void {
  const pagadas = actuales.filter((c) => c.estado === 'PAGADA');
  const numerosPagados = new Set(pagadas.map((c) => c.numero));
  for (const cuota of reprogramadas) {
    if (numerosPagados.has(cuota.numero)) {
      throw cuotaYaPagada(cuota.numero);
    }
  }

  const maxPagada = pagadas.reduce((max, c) => Math.max(max, c.numero), 0);
  const inicioEsperado = maxPagada + 1;
  if (reprogramadas[0]?.numero !== inicioEsperado) {
    throw numeracionReprogramacionInvalida(inicioEsperado);
  }
  if (pagadas.length + reprogramadas.length > MAX_CUOTAS_PLAN) {
    throw maximoCuotasExcedido(MAX_CUOTAS_PLAN);
  }

  const porNumero = new Map(actuales.map((c) => [c.numero, c]));
  const numerosNuevos = new Set(reprogramadas.map((c) => c.numero));

  for (const actual of actuales) {
    if (actual.estado === 'PAGADA') continue;
    if (
      !numerosNuevos.has(actual.numero) &&
      (aCentavos(actual.valorPagado) > 0 || actual.tieneAplicaciones)
    ) {
      throw cuotaConAplicacionesNoEliminable(actual.numero);
    }
  }

  reprogramadas.forEach((cuota, indice) => {
    const previa = porNumero.get(cuota.numero);
    if (previa && aCentavos(cuota.valor) < aCentavos(previa.valorPagado)) {
      throw valorMenorAPagado(indice, previa.valorPagado);
    }
    if (cuota.fechaVencimiento < poliza.fechaInicio || cuota.fechaVencimiento > poliza.fechaFin) {
      throw planFueraDeVigencia(indice);
    }
  });

  const suma = sumarMontos([...pagadas.map((c) => c.valor), ...reprogramadas.map((c) => c.valor)]);
  if (aCentavos(suma) !== aCentavos(poliza.primaTotal)) {
    throw planNoCuadra(suma, sumarMontos([poliza.primaTotal]));
  }
}
