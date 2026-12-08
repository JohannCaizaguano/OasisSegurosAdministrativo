import { z } from 'zod';
import { montoDecimalSchema, validarRangoFechas } from './common.schema';

export const conciliacionAseguradoraQuerySchema = z
  .object({
    aseguradoraId: z.uuid('Seleccione una aseguradora'),
    desde: z.iso.date('Indique la fecha inicial'),
    hasta: z.iso.date('Indique la fecha final'),
  })
  .superRefine(validarRangoFechas);
export type ConciliacionAseguradoraQuery = z.infer<typeof conciliacionAseguradoraQuerySchema>;

export const filaConciliacionAseguradoraSchema = z.object({
  pagoId: z.uuid(),
  fechaPago: z.iso.date(),
  numeroPoliza: z.string(),
  clienteNombre: z.string(),
  monto: montoDecimalSchema,
  metodo: z.string(),
  referencia: z.string().nullable(),
  codigoRecibo: z.string().nullable(),
});
export type FilaConciliacionAseguradora = z.infer<typeof filaConciliacionAseguradoraSchema>;

export const conciliacionAseguradoraRespuestaSchema = z.object({
  aseguradora: z.object({
    id: z.uuid(),
    nombre: z.string(),
    ruc: z.string(),
  }),
  desde: z.iso.date(),
  hasta: z.iso.date(),
  totalPagos: z.number().int().nonnegative(),
  montoTotal: montoDecimalSchema,
  items: z.array(filaConciliacionAseguradoraSchema),
});
export type ConciliacionAseguradoraRespuesta = z.infer<
  typeof conciliacionAseguradoraRespuestaSchema
>;

export const carteraVencidaQuerySchema = z.object({
  aseguradoraId: z.uuid().optional(),
  clienteId: z.uuid().optional(),
});
export type CarteraVencidaQuery = z.infer<typeof carteraVencidaQuerySchema>;

export const cuotaVencidaReporteSchema = z.object({
  cuotaId: z.uuid(),
  polizaId: z.uuid(),
  numeroPoliza: z.string(),
  aseguradoraId: z.uuid(),
  aseguradoraNombre: z.string(),
  numeroCuota: z.number().int().positive(),
  fechaVencimiento: z.iso.date(),
  diasAtraso: z.number().int().nonnegative(),
  pendiente: montoDecimalSchema,
});
export type CuotaVencidaReporte = z.infer<typeof cuotaVencidaReporteSchema>;

export const grupoCarteraVencidaClienteSchema = z.object({
  clienteId: z.uuid(),
  clienteNombre: z.string(),
  totalCuotas: z.number().int().nonnegative(),
  montoVencido: montoDecimalSchema,
  maxDiasAtraso: z.number().int().nonnegative(),
  cuotas: z.array(cuotaVencidaReporteSchema),
});
export type GrupoCarteraVencidaCliente = z.infer<typeof grupoCarteraVencidaClienteSchema>;

export const grupoCarteraVencidaAseguradoraSchema = z.object({
  aseguradoraId: z.uuid(),
  aseguradoraNombre: z.string(),
  totalCuotas: z.number().int().nonnegative(),
  montoVencido: montoDecimalSchema,
});
export type GrupoCarteraVencidaAseguradora = z.infer<typeof grupoCarteraVencidaAseguradoraSchema>;

export const carteraVencidaRespuestaSchema = z.object({
  generadoEn: z.iso.datetime({ offset: true }),
  totalCuotas: z.number().int().nonnegative(),
  montoTotalVencido: montoDecimalSchema,
  porCliente: z.array(grupoCarteraVencidaClienteSchema),
  porAseguradora: z.array(grupoCarteraVencidaAseguradoraSchema),
});
export type CarteraVencidaRespuesta = z.infer<typeof carteraVencidaRespuestaSchema>;
