import { z } from 'zod';
import { VISTAS_CARTERA } from '../constants/estados';
import { estadoCuotaSchema } from './cuota.schema';
import {
  montoDecimalSchema,
  paginacionQuerySchema,
  vacioComoAusente,
  validarRangoFechas,
} from './common.schema';

export const ORDENES_CARTERA = [
  'vencimientoAsc',
  'vencimientoDesc',
  'montoDesc',
  'atrasoDesc',
] as const;
export type OrdenCartera = (typeof ORDENES_CARTERA)[number];
export const ordenCarteraSchema = z.enum(ORDENES_CARTERA);

/** `GET /cuotas` (HU-38, D16): `desde` y `hasta` filtran por `fechaVencimiento`. */
export const listarCarteraQuerySchema = paginacionQuerySchema
  .extend({
    vista: z.enum(VISTAS_CARTERA).default('TODAS'),
    orden: ordenCarteraSchema.optional(),
    clienteId: z.uuid().optional(),
    aseguradoraId: z.uuid().optional(),
    desde: z.iso.date().optional(),
    hasta: z.iso.date().optional(),
  })
  .superRefine(validarRangoFechas);
export type ListarCarteraQuery = z.infer<typeof listarCarteraQuerySchema>;

export const filaCarteraSchema = z.object({
  cuotaId: z.uuid(),
  numero: z.number().int().positive(),
  valor: montoDecimalSchema,
  /** `valor − valorPagado`. */
  pendiente: montoDecimalSchema,
  fechaVencimiento: z.iso.date(),
  /** 0 si la cuota aún no vence. */
  diasAtraso: z.number().int().nonnegative(),
  estado: estadoCuotaSchema.exclude(['PAGADA']),
  poliza: z.object({
    id: z.uuid(),
    numero: z.string(),
    ramo: z.string(),
    ramoCodigo: z.string(),
    aseguradora: z.string(),
  }),
  cliente: z.object({ id: z.uuid(), nombre: z.string() }),
});
export type FilaCartera = z.infer<typeof filaCarteraSchema>;

export const crearGestionCobranzaSchema = z.object({
  contactado: z.boolean().default(true),
  nota: z
    .string()
    .trim()
    .min(1, 'La nota es obligatoria')
    .max(500, 'La nota no puede superar los 500 caracteres'),
  promesaPagoFecha: z.preprocess(vacioComoAusente, z.iso.date().optional()),
});
export type CrearGestionCobranzaInput = z.infer<typeof crearGestionCobranzaSchema>;

export const gestionCobranzaSchema = z.object({
  id: z.uuid(),
  cuotaId: z.uuid(),
  contactado: z.boolean(),
  nota: z.string(),
  promesaPagoFecha: z.iso.date().nullable(),
  registradoPorId: z.uuid().nullable(),
  registradoPorNombre: z.string().nullable().optional(),
  creadoEn: z.iso.datetime(),
});
export type GestionCobranza = z.infer<typeof gestionCobranzaSchema>;
