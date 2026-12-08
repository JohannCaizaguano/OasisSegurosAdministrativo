import { z } from 'zod';
import { ESTADOS_RECIBO, ESTADOS_VERIFICACION, METODOS_PAGO } from '../constants/estados';
import {
  bigintStringSchema,
  hex32Schema,
  montoDecimalSchema,
  paginacionQuerySchema,
  validarRangoFechas,
} from './common.schema';

export const estadoReciboSchema = z.enum(ESTADOS_RECIBO);
export const estadoVerificacionSchema = z.enum(ESTADOS_VERIFICACION);

export const txHashSchema = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'Hash de transacción inválido');

export const reciboResumenSchema = z.object({
  id: z.uuid(),
  codigo: z.string().min(6).max(32),
  estado: estadoReciboSchema,
  idOnchain: hex32Schema,
  hashRecibo: hex32Schema,
  txHash: txHashSchema.nullish(),
  creadoEn: z.iso.datetime(),
  enviadoEn: z.iso.datetime().nullish(),
  ancladoEn: z.iso.datetime().nullish(),
});
export type ReciboResumen = z.infer<typeof reciboResumenSchema>;

/** D6: estricto, para que el payload canónico y la sal no vuelvan a salir del API. */
export const reciboDetalleSchema = z.strictObject({
  ...reciboResumenSchema.shape,
  pagoId: z.uuid(),
  numeroPoliza: z.string(),
  blockNumber: bigintStringSchema.nullish(),
  gasUsed: bigintStringSchema.nullish(),
  effectiveGasPrice: bigintStringSchema.nullish(),
  chainId: z.number().int(),
  contractAddress: z.string(),
  intentos: z.number().int().nonnegative(),
  ultimoError: z.string().nullish(),
  explorerUrl: z.string().nullish(),
  /** HU-27 (D17): motivo y fecha de la anulación; `null` mientras el recibo sigue vigente. */
  motivoAnulacion: z.string().nullable(),
  anuladoEn: z.iso.datetime().nullable(),
});
export type ReciboDetalle = z.infer<typeof reciboDetalleSchema>;

/**
 * Recibo imprimible (HU-25, D7): solo lo que se entrega al cliente. Estricto en cada nivel para
 * que un dato interno o la identificación completa no se cuelen en la respuesta.
 */
export const reciboImprimibleSchema = z.strictObject({
  codigo: z.string(),
  estadoAnclaje: estadoReciboSchema,
  emitidoEn: z.iso.datetime(),
  ancladoEn: z.iso.datetime().nullable(),
  explorerUrl: z.string().nullable(),
  pago: z.strictObject({
    monto: montoDecimalSchema,
    fechaPago: z.iso.date(),
    metodo: z.enum(METODOS_PAGO),
    referencia: z.string().nullable(),
  }),
  poliza: z.strictObject({
    numero: z.string(),
    ramo: z.string(),
    aseguradora: z.string(),
  }),
  cliente: z.strictObject({
    nombre: z.string(),
    identificacionEnmascarada: z.string(),
  }),
});
export type ReciboImprimible = z.infer<typeof reciboImprimibleSchema>;

/** `?estados=ENVIADO,PENDIENTE_ANCLAJE`: varios estados en un solo parámetro, sin huecos. */
const estadosReciboQuerySchema = z.preprocess((valor) => {
  if (typeof valor !== 'string') return valor;
  if (valor.trim() === '') return undefined;
  return valor
    .split(',')
    .map((estado) => estado.trim())
    .filter((estado) => estado.length > 0);
}, z.array(estadoReciboSchema).min(1, 'Indique al menos un estado de recibo').optional());

export const listarRecibosQuerySchema = paginacionQuerySchema
  .extend({
    estado: estadoReciboSchema.optional(),
    /** Vista «En proceso» (D19): PENDIENTE_ANCLAJE + ENVIADO en una sola consulta. */
    estados: estadosReciboQuerySchema,
    /** HU-10 (D7): los recibos de la ficha del cliente. */
    clienteId: z.uuid().optional(),
    polizaId: z.uuid().optional(),
    desde: z.iso.date().optional(),
    hasta: z.iso.date().optional(),
    q: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine(validarRangoFechas);
export type ListarRecibosQuery = z.infer<typeof listarRecibosQuerySchema>;

export const reenviarCorreoReciboRespuestaSchema = z.object({
  correoEnviado: z.boolean(),
});
export type ReenviarCorreoReciboRespuesta = z.infer<typeof reenviarCorreoReciboRespuestaSchema>;

/**
 * D19: el recibo en el portal del cliente. Estricto para que la sal, el payload y el motivo de la
 * anulación (que puede citar datos personales) no lleguen al cliente.
 */
export const miReciboSchema = z.strictObject({
  ...reciboResumenSchema.shape,
  numeroPoliza: z.string(),
  monto: montoDecimalSchema,
  fechaPago: z.iso.date(),
});
export type MiRecibo = z.infer<typeof miReciboSchema>;

/**
 * Código público del recibo (`RC-` + 12 hex); se valida para que una cadena
 * arbitraria no llegue a la consulta a la base de datos.
 */
export const codigoReciboSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^RC-[0-9A-F]{12}$/, 'El código del recibo tiene el formato RC-XXXXXXXXXXXX');

/**
 * Resultado de verificar un recibo: solo identificadores opacos, hashes, estado y
 * metadatos de la cadena (nunca datos personales).
 */
export const verificacionReciboSchema = z.object({
  codigo: z.string(),
  estado: estadoVerificacionSchema,
  hashRecibo: hex32Schema,
  hashOnchain: hex32Schema.nullish(),
  txHash: txHashSchema.nullish(),
  blockNumber: bigintStringSchema.nullish(),
  ancladoEn: z.iso.datetime().nullish(),
  chainId: z.number().int(),
  // null solo cuando el código no existe y el contrato aún no está desplegado.
  contractAddress: z.string().nullish(),
  explorerUrl: z.string().nullish(),
  verificadoEn: z.iso.datetime(),
});
export type VerificacionRecibo = z.infer<typeof verificacionReciboSchema>;

/** HU-27 (D17): cuerpo de `POST /recibos/:id/anular`; solo el ADMIN y solo recibos ANCLADOS. */
export const anularReciboSchema = z.object({
  confirmado: z.literal(true, {
    error: 'Debe confirmar la anulación para continuar',
  }),
  motivo: z
    .string()
    .trim()
    .min(10, 'El motivo debe tener al menos 10 caracteres')
    .max(300, 'El motivo no puede superar los 300 caracteres'),
});
export type AnularReciboInput = z.infer<typeof anularReciboSchema>;
