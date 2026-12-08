import { z } from 'zod';
import { montoDecimalSchema, vacioComoAusente, validarRangoFechas } from './common.schema';

export const indicadoresPersonalQuerySchema = z
  .object({
    desde: z.preprocess(vacioComoAusente, z.iso.date().optional()),
    hasta: z.preprocess(vacioComoAusente, z.iso.date().optional()),
  })
  .superRefine(validarRangoFechas);
export type IndicadoresPersonalQuery = z.infer<typeof indicadoresPersonalQuerySchema>;

/** Mes calendario de Guayaquil como `AAAA-MM`. */
const mesSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const cobroMensualSchema = z.object({
  mes: mesSchema,
  /** Σ pagos VALIDADOS cuya `fechaPago` cae en el mes. */
  monto: montoDecimalSchema,
  pagos: z.number().int().nonnegative(),
});
export type CobroMensual = z.infer<typeof cobroMensualSchema>;

const pagoPorValidarSchema = z.object({
  id: z.uuid(),
  numeroPoliza: z.string(),
  cliente: z.string(),
  monto: montoDecimalSchema,
  fechaPago: z.iso.date(),
  /** Días desde el registro del pago, con «hoy» de Guayaquil. */
  diasEspera: z.number().int().nonnegative(),
});

const cuotaProximaSchema = z.object({
  cuotaId: z.uuid(),
  polizaId: z.uuid(),
  numeroPoliza: z.string(),
  cliente: z.string(),
  numero: z.number().int().positive(),
  fechaVencimiento: z.iso.date(),
  pendiente: montoDecimalSchema,
  /** Negativo si ya venció. */
  diasRestantes: z.number().int(),
});

const segmentoCarteraSchema = z.object({
  id: z.uuid(),
  nombre: z.string(),
  polizas: z.number().int().nonnegative(),
  /** Σ prima de las pólizas VIGENTES. */
  primaVigente: montoDecimalSchema,
  /** Σ pendiente de sus cuotas no pagadas de pólizas VIGENTES. */
  pendiente: montoDecimalSchema,
});

/**
 * `GET /indicadores` (HU-30, ADMIN y OPERADOR): el panel del personal en una sola consulta.
 * Los montos son decimales en texto (centavos exactos); «hoy» y los meses son de Guayaquil.
 */
export const indicadoresPersonalSchema = z.object({
  generadoEn: z.iso.datetime({ offset: true }),
  porValidar: z.object({
    total: z.number().int().nonnegative(),
    monto: montoDecimalSchema,
    /** Los cuatro que más esperan, del más antiguo al más reciente. */
    antiguos: z.array(pagoPorValidarSchema).max(4),
  }),
  cobranza: z.object({
    /** Doce meses, del más antiguo al actual (incluido), sin huecos: un mes sin cobros va en 0. */
    meses: z.array(cobroMensualSchema).length(12),
    mesActual: montoDecimalSchema,
    mesAnterior: montoDecimalSchema,
    /** Cuotas que vencen en el mes actual: lo esperado y lo ya cubierto de ellas. */
    esperadoMes: montoDecimalSchema,
    cubiertoMes: montoDecimalSchema,
  }),
  cartera: z.object({
    /** Pendiente de cuotas no pagadas de pólizas VIGENTES que vencen después de 7 días. */
    alDia: montoDecimalSchema,
    /** `hoy ≤ vencimiento ≤ hoy + 7`. */
    porVencer: montoDecimalSchema,
    vencida: montoDecimalSchema,
    cuotasPorVencer: z.number().int().nonnegative(),
    cuotasVencidas: z.number().int().nonnegative(),
  }),
  polizas: z.object({
    vigentes: z.number().int().nonnegative(),
    enMora: z.number().int().nonnegative(),
    primaVigente: montoDecimalSchema,
    clientesActivos: z.number().int().nonnegative(),
  }),
  /** HU-67: pólizas VIGENTES cuya `fechaFin` cae dentro de los próximos 30 días en Guayaquil. */
  polizasPorVencer30Dias: z.number().int().nonnegative(),
  recibos: z.object({
    anclados: z.number().int().nonnegative(),
    enProceso: z.number().int().nonnegative(),
    fallidos: z.number().int().nonnegative(),
  }),
  /** Ordenadas por `primaVigente` descendente. */
  porAseguradora: z.array(segmentoCarteraSchema),
  /** Ramos con pólizas VIGENTES, ordenados por `primaVigente` descendente; `id` es el del ramo. */
  porRamo: z.array(segmentoCarteraSchema.extend({ codigo: z.string() })),
  /** Hasta seis cuotas no pagadas de pólizas VIGENTES: primero las vencidas, luego por fecha. */
  proximasCuotas: z.array(cuotaProximaSchema).max(6),
});
export type IndicadoresPersonal = z.infer<typeof indicadoresPersonalSchema>;

const cuotaClienteSchema = z.object({
  numero: z.number().int().positive(),
  fechaVencimiento: z.iso.date(),
  valor: montoDecimalSchema,
  pendiente: montoDecimalSchema,
  estado: z.enum(['PENDIENTE', 'PARCIAL', 'PAGADA', 'VENCIDA']),
});

/**
 * `GET /mis-indicadores` (CLIENTE): avance de cada póliza propia y sus cuotas, para el inicio del
 * portal. Nunca incluye datos de otro cliente.
 */
export const indicadoresClienteSchema = z.object({
  polizas: z.array(
    z.object({
      id: z.uuid(),
      numero: z.string(),
      ramo: z.string(),
      ramoCodigo: z.string(),
      aseguradora: z.string(),
      estado: z.enum(['VIGENTE', 'VENCIDA', 'CANCELADA']),
      enMora: z.boolean(),
      fechaInicio: z.iso.date(),
      fechaFin: z.iso.date(),
      primaTotal: montoDecimalSchema,
      /** Σ pagos VALIDADOS de la póliza. */
      pagado: montoDecimalSchema,
      cuotas: z.array(cuotaClienteSchema),
    }),
  ),
  /** Doce meses de pagos VALIDADOS del cliente, como en el panel del personal. */
  pagosPorMes: z.array(cobroMensualSchema).length(12),
});
export type IndicadoresCliente = z.infer<typeof indicadoresClienteSchema>;
