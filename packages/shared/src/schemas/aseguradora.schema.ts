import { z } from 'zod';
import { validarIdentificacion } from '../validacion/identificacion';
import { montoDecimalSchema, paginacionQuerySchema } from './common.schema';

const booleanoQuerySchema = z.preprocess((valor) => {
  if (valor === '' || valor === undefined) return undefined;
  if (valor === true || valor === 'true') return true;
  if (valor === false || valor === 'false') return false;
  return valor;
}, z.boolean().optional());

export const crearAseguradoraSchema = z.object({
  nombre: z.string().trim().min(2).max(200),
  ruc: z
    .string()
    .trim()
    .superRefine((valor, ctx) => {
      const mensaje = validarIdentificacion('RUC', valor);
      if (mensaje) {
        ctx.addIssue({ code: 'custom', message: mensaje });
      }
    }),
});
export type CrearAseguradoraInput = z.infer<typeof crearAseguradoraSchema>;

export const actualizarAseguradoraSchema = crearAseguradoraSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debe enviar al menos un campo a actualizar',
  });
export type ActualizarAseguradoraInput = z.infer<typeof actualizarAseguradoraSchema>;

export const aseguradoraSchema = crearAseguradoraSchema.extend({
  id: z.uuid(),
  activo: z.boolean().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Aseguradora = z.infer<typeof aseguradoraSchema>;

export const aseguradoraDetalleSchema = aseguradoraSchema.extend({
  activo: z.boolean(),
  totalPolizas: z.number().int().nonnegative(),
  polizasVigentes: z.number().int().nonnegative(),
  primaVigenteTotal: montoDecimalSchema,
  carteraVencidaTotal: montoDecimalSchema,
});
export type AseguradoraDetalle = z.infer<typeof aseguradoraDetalleSchema>;

export const listarAseguradorasQuerySchema = paginacionQuerySchema.extend({
  q: z.string().trim().min(1).max(120).optional(),
  incluirInactivas: booleanoQuerySchema,
});
export type ListarAseguradorasQuery = z.infer<typeof listarAseguradorasQuerySchema>;
