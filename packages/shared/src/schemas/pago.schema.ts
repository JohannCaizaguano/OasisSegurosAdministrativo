import { z } from 'zod';
import { ESTADOS_PAGO, METODOS_PAGO } from '../constants/estados';
import { fechaEnGuayaquil } from '../dominio/fechas';
import { montoDecimalSchema, paginacionQuerySchema, validarRangoFechas } from './common.schema';
import { estadoReciboSchema, reciboResumenSchema } from './recibo.schema';

export const metodoPagoSchema = z.enum(METODOS_PAGO);
export const estadoPagoSchema = z.enum(ESTADOS_PAGO);

const montoPagoSchema = montoDecimalSchema.refine(
  (valor) => Number(valor) > 0,
  'El monto debe ser mayor que cero',
);

const fechaPagoSchema = z.iso
  .date()
  .refine((fecha) => fecha <= fechaEnGuayaquil(new Date()), 'La fecha de pago no puede ser futura');

const referenciaPagoSchema = z
  .string()
  .trim()
  .min(1, 'La referencia es obligatoria')
  .max(100, 'La referencia no puede superar los 100 caracteres');

const notaPagoSchema = z.string().trim().max(300, 'La nota no puede superar los 300 caracteres');

/** D6: monto positivo, referencia obligatoria y fecha que no sea futura en Guayaquil. */
export const crearPagoSchema = z.object({
  polizaId: z.uuid('Seleccione una póliza'),
  monto: montoPagoSchema,
  fechaPago: fechaPagoSchema,
  metodo: metodoPagoSchema,
  referencia: referenciaPagoSchema,
});
export type CrearPagoInput = z.infer<typeof crearPagoSchema>;

export const actualizarPagoSchema = z
  .object({
    monto: montoPagoSchema.optional(),
    fechaPago: fechaPagoSchema.optional(),
    metodoPagoId: z.uuid('Seleccione un método de pago').optional(),
    referencia: referenciaPagoSchema.optional(),
    nota: notaPagoSchema.nullable().optional(),
  })
  .refine((value) => Object.values(value).some((campo) => campo !== undefined), {
    message: 'Debe enviar al menos un campo a actualizar',
  });
export type ActualizarPagoInput = z.infer<typeof actualizarPagoSchema>;

export const reportarPagoClienteSchema = z.object({
  polizaId: z.uuid('Seleccione una póliza'),
  monto: montoPagoSchema,
  fechaPago: fechaPagoSchema,
  metodoPagoId: z.uuid('Seleccione un método de pago'),
  referencia: referenciaPagoSchema,
  nota: notaPagoSchema.optional(),
});
export type ReportarPagoClienteInput = z.infer<typeof reportarPagoClienteSchema>;

export const listarPagosQuerySchema = paginacionQuerySchema
  .extend({
    estado: estadoPagoSchema.optional(),
    polizaId: z.uuid().optional(),
    clienteId: z.uuid().optional(),
    desde: z.iso.date().optional(),
    hasta: z.iso.date().optional(),
    q: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine(validarRangoFechas);
export type ListarPagosQuery = z.infer<typeof listarPagosQuerySchema>;

export const pagoSchema = z.object({
  id: z.uuid(),
  polizaId: z.uuid(),
  numeroPoliza: z.string().optional(),
  monto: montoDecimalSchema,
  fechaPago: z.string(),
  metodo: metodoPagoSchema,
  referencia: z.string().nullish(),
  estado: estadoPagoSchema,
  registradoPorId: z.uuid().nullish(),
  validadoPorId: z.uuid().nullish(),
  validadoEn: z.iso.datetime().nullish(),
  rechazadoPorId: z.uuid().nullish(),
  rechazadoEn: z.iso.datetime().nullish(),
  /** Nota de auditoría del operador. Interna: nunca se ancla. */
  nota: z.string().nullish(),
  /** Motivo obligatorio del rechazo (HU-19). */
  motivoRechazo: z.string().nullish(),
  comprobanteNombre: z.string().nullish(),
  tieneComprobante: z.boolean().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Pago = z.infer<typeof pagoSchema>;

/**
 * Fila de `/mis-pagos` (D7): el recibo solo existe si el pago fue validado. La `nota` es interna
 * del operador y no se expone al cliente.
 */
export const pagoClienteSchema = pagoSchema.omit({ nota: true }).extend({
  recibo: z.object({ id: z.uuid(), codigo: z.string() }).nullable(),
});
export type PagoCliente = z.infer<typeof pagoClienteSchema>;

const aplicacionDePagoSchema = z.object({
  cuotaNumero: z.number().int().positive(),
  monto: montoDecimalSchema,
});

/** `GET /pagos/:id` (D14): a qué cuotas se aplicó el pago y su recibo, si fue validado. */
export const pagoDetalleSchema = pagoSchema.extend({
  aplicaciones: z.array(aplicacionDePagoSchema),
  recibo: z.object({ id: z.uuid(), codigo: z.string(), estado: estadoReciboSchema }).nullable(),
});
export type PagoDetalle = z.infer<typeof pagoDetalleSchema>;

/** D19 de S6: el pago que ve su dueño, con las cuotas tocadas y el estado de su recibo. */
export const miPagoDetalleSchema = pagoClienteSchema.extend({
  aplicaciones: z.array(aplicacionDePagoSchema),
  recibo: z.object({ id: z.uuid(), codigo: z.string(), estado: estadoReciboSchema }).nullable(),
});
export type MiPagoDetalle = z.infer<typeof miPagoDetalleSchema>;

export const validarPagoResponseSchema = z.object({
  pago: pagoSchema,
  recibo: reciboResumenSchema,
});
export type ValidarPagoResponse = z.infer<typeof validarPagoResponseSchema>;

/**
 * Cuerpo de `PATCH /pagos/:id/validar`: exige confirmación explícita; la nota
 * es interna y nunca se ancla.
 */
export const validarPagoSchema = z.object({
  confirmado: z.literal(true, {
    error: 'Debe confirmar la validación para continuar',
  }),
  nota: z.string().trim().max(300).optional(),
});
export type ValidarPagoInput = z.infer<typeof validarPagoSchema>;

/** Cuerpo de `PATCH /pagos/:id/rechazar`: el motivo es obligatorio. */
export const rechazarPagoSchema = z.object({
  confirmado: z.literal(true, {
    error: 'Debe confirmar el rechazo para continuar',
  }),
  motivo: z
    .string()
    .trim()
    .min(5, 'El motivo debe tener al menos 5 caracteres')
    .max(300, 'El motivo no puede superar los 300 caracteres'),
});
export type RechazarPagoInput = z.infer<typeof rechazarPagoSchema>;

/** HU-71: validación en lote de 1 a 50 pagos con confirmación explícita. */
export const validarPagosLoteSchema = z.object({
  pagoIds: z
    .array(z.uuid('Identificador de pago inválido'))
    .min(1, 'Seleccione al menos un pago')
    .max(50, 'Solo se pueden validar hasta 50 pagos por lote'),
  confirmado: z.literal(true, {
    error: 'Debe confirmar la validación del lote para continuar',
  }),
});
export type ValidarPagosLoteInput = z.infer<typeof validarPagosLoteSchema>;

export const pagoLoteValidadoSchema = z.object({
  pagoId: z.uuid(),
  reciboId: z.uuid(),
  codigo: z.string(),
});
export type PagoLoteValidado = z.infer<typeof pagoLoteValidadoSchema>;

export const pagoLoteFallidoSchema = z.object({
  pagoId: z.uuid(),
  motivo: z.string(),
  mensaje: z.string(),
});
export type PagoLoteFallido = z.infer<typeof pagoLoteFallidoSchema>;

export const validarPagosLoteRespuestaSchema = z.object({
  validados: z.array(pagoLoteValidadoSchema),
  fallidos: z.array(pagoLoteFallidoSchema),
});
export type ValidarPagosLoteRespuesta = z.infer<typeof validarPagosLoteRespuestaSchema>;
