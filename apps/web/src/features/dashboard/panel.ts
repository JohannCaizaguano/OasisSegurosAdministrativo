import type { Pago } from '@oasis/shared';

const ZONA = 'America/Guayaquil';

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const PARTES_FECHA = new Intl.DateTimeFormat('es-EC', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: ZONA,
});

const HORA = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  hourCycle: 'h23',
  timeZone: ZONA,
});

/** Dinero decimal en texto → centavos enteros. */
function centavos(monto: string): number {
  return Math.round(Number(monto) * 100);
}

export function saludoPorHora(ahora: Date): string {
  const hora = Number(HORA.format(ahora));
  if (hora < 12) {
    return 'Buenos días';
  }
  return hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}

/** «lunes 30 de noviembre», con el día de Guayaquil. */
export function fechaLarga(ahora: Date): string {
  const partes = Object.fromEntries(
    PARTES_FECHA.formatToParts(ahora).map((parte) => [parte.type, parte.value]),
  );
  return `${partes.weekday} ${partes.day} de ${partes.month}`;
}

export function primerNombre(nombre: string | undefined): string {
  return nombre?.trim().split(/\s+/)[0] ?? '';
}

/** `AAAA-MM` → nombre del mes, o su inicial en mayúscula. */
export function nombreMes(mes: string, inicial = false): string {
  const nombre = MESES[Number(mes.slice(5, 7)) - 1] ?? '';
  return inicial ? nombre.charAt(0).toUpperCase() : nombre;
}

/** Parte de un total como entero entre 0 y 100. */
export function porcentaje(parte: string, total: string): number {
  const base = centavos(total);
  if (base <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((centavos(parte) / base) * 100)));
}

export type Variacion = { tipo: 'sube' | 'baja' | 'igual' | 'nuevo'; porcentaje: number };

/** Cambio del mes actual contra el anterior; `nuevo` si antes no hubo cobros. */
export function variacion(actual: string, anterior: string): Variacion {
  const ahora = centavos(actual);
  const antes = centavos(anterior);
  if (antes === 0) {
    return { tipo: ahora > 0 ? 'nuevo' : 'igual', porcentaje: 0 };
  }
  const cambio = Math.round(((ahora - antes) / antes) * 100);
  if (cambio === 0) {
    return { tipo: 'igual', porcentaje: 0 };
  }
  return { tipo: cambio > 0 ? 'sube' : 'baja', porcentaje: Math.abs(cambio) };
}

/** Altura de una barra (0–100) contra el máximo de la serie. */
export function alturaBarra(monto: string, maximo: string): number {
  const tope = centavos(maximo);
  return tope <= 0 ? 0 : Math.round((centavos(monto) / tope) * 100);
}

/** Promedio de una serie de montos, redondeado al centavo, como decimal en texto. */
export function promedioMensual(montos: string[]): string {
  if (montos.length === 0) {
    return '0.00';
  }
  const suma = montos.reduce((total, monto) => total + centavos(monto), 0);
  return (Math.round(suma / montos.length) / 100).toFixed(2);
}

const MINUTO_MS = 60_000;

function conPlural(cantidad: number, singular: string, plural: string): string {
  return `hace ${cantidad} ${cantidad === 1 ? singular : plural}`;
}

/** «hace 5 horas» desde un instante ISO; un reloj adelantado no da tiempos negativos. */
export function haceTiempo(instante: string, ahora: Date): string {
  const minutos = Math.floor((ahora.getTime() - new Date(instante).getTime()) / MINUTO_MS);
  if (minutos < 1) {
    return 'hace un momento';
  }
  if (minutos < 60) {
    return `hace ${minutos} min`;
  }
  const horas = Math.floor(minutos / 60);
  if (horas < 24) {
    return conPlural(horas, 'hora', 'horas');
  }
  return conPlural(Math.floor(horas / 24), 'día', 'días');
}

export interface EventoPago {
  pago: Pago;
  /** Cuándo ocurrió: el registro o la validación. */
  instante: string;
}

/** Registros y validaciones en una sola línea de tiempo, del evento más reciente al más antiguo. */
export function actividadReciente(
  registrados: Pago[],
  validados: Pago[],
  limite: number,
): EventoPago[] {
  const eventos = [
    ...registrados.map((pago) => ({ pago, instante: pago.createdAt })),
    ...validados.map((pago) => ({ pago, instante: pago.validadoEn ?? pago.updatedAt })),
  ];
  return eventos.sort((a, b) => Date.parse(b.instante) - Date.parse(a.instante)).slice(0, limite);
}
