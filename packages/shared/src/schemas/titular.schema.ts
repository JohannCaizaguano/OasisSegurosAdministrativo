import { z } from 'zod';
import { ESTADOS_SOLICITUD_TITULAR, TIPOS_SOLICITUD_TITULAR } from '../constants/estados';
import { paginacionQuerySchema, respuestaPaginadaSchema, vacioComoAusente } from './common.schema';

export const tipoSolicitudTitularSchema = z.enum(TIPOS_SOLICITUD_TITULAR);
export const estadoSolicitudTitularSchema = z.enum(ESTADOS_SOLICITUD_TITULAR);

/** HU-53 (D12): la solicitud se registra para un cliente y con su tipo. */
export const crearSolicitudTitularSchema = z.object({
  clienteId: z.uuid('Seleccione un cliente'),
  tipo: tipoSolicitudTitularSchema,
});
export type CrearSolicitudTitularInput = z.infer<typeof crearSolicitudTitularSchema>;

/** D12: se resuelve con una nota; la eliminación (D13) es solo del ADMIN. */
export const resolverSolicitudTitularSchema = z.object({
  nota: z
    .string()
    .trim()
    .min(5, 'La nota debe tener al menos 5 caracteres')
    .max(500, 'La nota no puede superar los 500 caracteres'),
});
export type ResolverSolicitudTitularInput = z.infer<typeof resolverSolicitudTitularSchema>;

/** D12: fila del listado, con el vencimiento y el aviso de «por vencer» que calcula el API. */
export const solicitudTitularSchema = z.object({
  id: z.uuid(),
  clienteId: z.uuid(),
  clienteNombre: z.string(),
  tipo: tipoSolicitudTitularSchema,
  recibidaEn: z.iso.datetime(),
  venceEn: z.iso.datetime(),
  estado: estadoSolicitudTitularSchema,
  resueltaEn: z.iso.datetime().nullable(),
  resueltaPorId: z.uuid().nullable(),
  /** Lo que escribió el cliente al pedirla; `nota` es la respuesta del personal. */
  detalleCliente: z.string().nullable(),
  nota: z.string().nullable(),
  /** D12: faltan dos días o menos para el vencimiento y la solicitud sigue PENDIENTE. */
  porVencer: z.boolean(),
});
export type SolicitudTitular = z.infer<typeof solicitudTitularSchema>;

export const listarSolicitudesTitularQuerySchema = paginacionQuerySchema.extend({
  tipo: tipoSolicitudTitularSchema.optional(),
  estado: estadoSolicitudTitularSchema.optional(),
  q: z.preprocess(vacioComoAusente, z.string().trim().min(1).max(120).optional()),
});
export type ListarSolicitudesTitularQuery = z.infer<typeof listarSolicitudesTitularQuerySchema>;

export const crearMiSolicitudClienteSchema = z.object({
  tipo: tipoSolicitudTitularSchema,
  detalle: z.preprocess(
    vacioComoAusente,
    z.string().trim().max(500, 'El detalle no puede superar los 500 caracteres').optional(),
  ),
});
export type CrearMiSolicitudClienteInput = z.infer<typeof crearMiSolicitudClienteSchema>;

export const listarSolicitudesTitularRespuestaSchema =
  respuestaPaginadaSchema(solicitudTitularSchema);
export type ListarSolicitudesTitularRespuesta = z.infer<
  typeof listarSolicitudesTitularRespuestaSchema
>;
