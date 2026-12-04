import type { IndicadoresCliente, PagoCliente } from '@oasis/shared';

import { nombreMes } from './panel';

export type PolizaCliente = IndicadoresCliente['polizas'][number];
export type CuotaCliente = PolizaCliente['cuotas'][number];

export type Urgente =
  | { tipo: 'VENCIDA'; poliza: PolizaCliente; cuotas: number; centavos: number }
  | { tipo: 'EN_VALIDACION'; pago: PagoCliente; poliza: PolizaCliente | null }
  | { tipo: 'PROXIMA'; poliza: PolizaCliente; cuota: CuotaCliente }
  | { tipo: 'AL_DIA' };

/** Los montos viajan como decimales en texto: la aritmética va en centavos enteros. */
export function centavosDe(monto: string): number {
  return Math.round(Number(monto) * 100);
}

/** Porcentaje entero de la prima ya pagado, acotado a 0–100. */
export function avanceDe(poliza: PolizaCliente): number {
  const prima = centavosDe(poliza.primaTotal);
  if (prima <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.floor((centavosDe(poliza.pagado) / prima) * 100)));
}

function porFecha(a: CuotaCliente, b: CuotaCliente): number {
  return a.fechaVencimiento.localeCompare(b.fechaVencimiento) || a.numero - b.numero;
}

/** Primera cuota sin pagar de una póliza vigente. */
export function proximaCuotaDe(poliza: PolizaCliente): CuotaCliente | null {
  if (poliza.estado !== 'VIGENTE') {
    return null;
  }
  return poliza.cuotas.filter((cuota) => cuota.estado !== 'PAGADA').sort(porFecha)[0] ?? null;
}

/** Lo más urgente para el cliente: cuota vencida, pago en validación, próxima cuota o nada. */
export function urgenteDe(polizas: PolizaCliente[], pagos: PagoCliente[]): Urgente {
  const vigentes = polizas.filter((poliza) => poliza.estado === 'VIGENTE');

  const enMora = vigentes
    .map((poliza) => ({ poliza, vencidas: poliza.cuotas.filter((c) => c.estado === 'VENCIDA') }))
    .filter(({ vencidas }) => vencidas.length > 0)
    .sort((a, b) => porFecha(a.vencidas[0], b.vencidas[0]))[0];
  if (enMora) {
    return {
      tipo: 'VENCIDA',
      poliza: enMora.poliza,
      cuotas: enMora.vencidas.length,
      centavos: enMora.vencidas.reduce((suma, cuota) => suma + centavosDe(cuota.pendiente), 0),
    };
  }

  const pago = pagos.find((p) => p.estado === 'REGISTRADO');
  if (pago) {
    return {
      tipo: 'EN_VALIDACION',
      pago,
      poliza: polizas.find((poliza) => poliza.id === pago.polizaId) ?? null,
    };
  }

  const proxima = vigentes
    .flatMap((poliza) => {
      const cuota = proximaCuotaDe(poliza);
      return cuota ? [{ poliza, cuota }] : [];
    })
    .sort((a, b) => porFecha(a.cuota, b.cuota))[0];
  return proxima ? { tipo: 'PROXIMA', ...proxima } : { tipo: 'AL_DIA' };
}

/** Pagos validados (monto y cantidad) del año del mes más reciente de la serie. */
export function pagadoEnElAnio(meses: IndicadoresCliente['pagosPorMes']): {
  anio: string;
  centavos: number;
  pagos: number;
} {
  const anio = (meses.at(-1)?.mes ?? '').slice(0, 4);
  const delAnio = meses.filter(({ mes }) => mes.startsWith(anio));
  return {
    anio,
    centavos: delAnio.reduce((suma, { monto }) => suma + centavosDe(monto), 0),
    pagos: delAnio.reduce((suma, { pagos }) => suma + pagos, 0),
  };
}

const MILISEGUNDOS_POR_DIA = 86_400_000;

/** Días entre dos fechas civiles `aaaa-mm-dd`, sin pasar por la zona horaria del navegador. */
export function diasHasta(fecha: string, hoy: string): number {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoy.split('-').map(Number);
  return Math.round(
    (Date.UTC(anio, mes - 1, dia) - Date.UTC(anioHoy, mesHoy - 1, diaHoy)) / MILISEGUNDOS_POR_DIA,
  );
}

/** Cuota sin pagar más cercana que vence hoy o después, entre las pólizas vigentes. */
export function proximoVencimientoDe(
  polizas: PolizaCliente[],
  hoy: string,
): { poliza: PolizaCliente; cuota: CuotaCliente } | null {
  return (
    polizas
      .filter((poliza) => poliza.estado === 'VIGENTE')
      .flatMap((poliza) =>
        poliza.cuotas
          .filter((cuota) => cuota.estado !== 'PAGADA' && cuota.fechaVencimiento >= hoy)
          .map((cuota) => ({ poliza, cuota })),
      )
      .sort((a, b) => porFecha(a.cuota, b.cuota))[0] ?? null
  );
}

export interface GrupoMes<T> {
  /** `AAAA-MM`. */
  mes: string;
  /** «Noviembre 2026». */
  titulo: string;
  pagos: T[];
}

/** Agrupa pagos ya ordenados por el mes de su fecha, conservando el orden. */
export function agruparPorMes<T extends Pick<PagoCliente, 'fechaPago'>>(pagos: T[]): GrupoMes<T>[] {
  const grupos: GrupoMes<T>[] = [];
  for (const pago of pagos) {
    const mes = pago.fechaPago.slice(0, 7);
    const ultimo = grupos.at(-1);
    if (ultimo?.mes === mes) {
      ultimo.pagos.push(pago);
    } else {
      const nombre = nombreMes(mes);
      grupos.push({
        mes,
        titulo: `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${mes.slice(0, 4)}`,
        pagos: [pago],
      });
    }
  }
  return grupos;
}

export const POLIZAS_EN_INICIO = 3;

/** Las pólizas que el inicio muestra: primero las que están en mora, sin perder el orden del API. */
export function polizasDestacadas<T extends { enMora: boolean }>(polizas: T[]): T[] {
  return [...polizas.filter((p) => p.enMora), ...polizas.filter((p) => !p.enMora)].slice(
    0,
    POLIZAS_EN_INICIO,
  );
}
