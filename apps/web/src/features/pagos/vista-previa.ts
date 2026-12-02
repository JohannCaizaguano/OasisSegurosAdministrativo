import {
  aCentavos,
  aMonto,
  aplicarPagoACuotas,
  montoDecimalSchema,
  type Cuota,
} from '@oasis/shared';

import { ESTADOS } from '@/components/estados';
import { formatearMoneda } from '@/lib/format';

/** Una cuota que el pago tocaría, para dibujarla en la línea de tiempo del formulario. */
export interface PasoVistaPrevia {
  numero: number;
  fechaVencimiento: string;
  monto: string;
  estado: 'PAGADA' | 'PARCIAL' | 'VENCIDA';
}

export type VistaPrevia =
  | { tipo: 'aplicacion'; frase: string; fraseCondicional: string; pasos: PasoVistaPrevia[] }
  | { tipo: 'supera-saldo'; pendiente: string };

function enumerar(partes: string[]): string {
  return partes.length > 1
    ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
    : (partes[0] ?? '');
}

function pendienteDe(cuotas: readonly Cuota[]): string {
  return aMonto(
    cuotas
      .filter((cuota) => cuota.estado !== 'PAGADA')
      .reduce((total, cuota) => total + aCentavos(cuota.valor) - aCentavos(cuota.valorPagado), 0),
  );
}

/**
 * D24: anticipa con la misma regla del API (`aplicarPagoACuotas`) qué cuotas cubriría el pago.
 * `null` si el monto aún no es válido.
 */
export function vistaPreviaAplicacion(
  cuotas: readonly Cuota[],
  monto: string,
  hoy: string,
): VistaPrevia | null {
  if (!montoDecimalSchema.safeParse(monto).success || aCentavos(monto) <= 0) {
    return null;
  }
  let resultado: ReturnType<typeof aplicarPagoACuotas>;
  try {
    resultado = aplicarPagoACuotas(cuotas, monto, hoy);
  } catch (error) {
    if (error instanceof RangeError) {
      return { tipo: 'supera-saldo', pendiente: pendienteDe(cuotas) };
    }
    throw error;
  }

  const porId = new Map(cuotas.map((cuota) => [cuota.id, cuota]));
  const indicativo: string[] = [];
  const condicional: string[] = [];
  const pasos: PasoVistaPrevia[] = [];
  resultado.cuotas.forEach(({ id, estado }, indice) => {
    const cuota = porId.get(id);
    pasos.push({
      numero: cuota?.numero ?? 0,
      fechaVencimiento: cuota?.fechaVencimiento ?? '',
      monto: resultado.aplicaciones[indice]?.monto ?? '0.00',
      estado: estado === 'PAGADA' || estado === 'VENCIDA' ? estado : 'PARCIAL',
    });
    const nombre = `la cuota ${cuota?.numero ?? '?'}`;
    if (estado === 'PAGADA') {
      indicativo.push(`${nombre} queda Pagada`);
      condicional.push(`${nombre} quedaría Pagada`);
      return;
    }
    const monto = formatearMoneda(resultado.aplicaciones[indice]?.monto ?? '0');
    const efecto =
      estado === 'VENCIDA' ? `sigue ${ESTADOS.cuota.VENCIDA.texto}` : ESTADOS.cuota.PARCIAL.texto;
    indicativo.push(`${nombre} recibe ${monto} (${efecto})`);
    condicional.push(`${nombre} recibiría ${monto} (${efecto})`);
  });
  return {
    tipo: 'aplicacion',
    frase: enumerar(indicativo),
    fraseCondicional: enumerar(condicional),
    pasos,
  };
}

export interface CuotaPorCubrir {
  numero: number;
  fechaVencimiento: string;
  pendiente: string;
}

/**
 * La primera cuota que el pago cubriría, con su pendiente (mismo orden que `aplicarPagoACuotas`):
 * alimenta la cuota y el monto del registro rápido.
 */
export function proximaCuota(cuotas: readonly Cuota[]): CuotaPorCubrir | null {
  const siguiente = cuotas
    .filter((cuota) => cuota.estado !== 'PAGADA')
    .map((cuota) => ({ cuota, pendiente: aCentavos(cuota.valor) - aCentavos(cuota.valorPagado) }))
    .filter(({ pendiente }) => pendiente > 0)
    .sort(
      (a, b) =>
        a.cuota.fechaVencimiento.localeCompare(b.cuota.fechaVencimiento) ||
        a.cuota.numero - b.cuota.numero,
    )[0];
  return siguiente
    ? {
        numero: siguiente.cuota.numero,
        fechaVencimiento: siguiente.cuota.fechaVencimiento,
        pendiente: aMonto(siguiente.pendiente),
      }
    : null;
}

/** Lo pendiente de la primera cuota que el pago cubriría. */
export function montoSugerido(cuotas: readonly Cuota[]): string | null {
  return proximaCuota(cuotas)?.pendiente ?? null;
}
