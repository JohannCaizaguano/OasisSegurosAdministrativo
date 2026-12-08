import { z } from 'zod';

const codigoCatalogoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, 'El código debe tener al menos 2 caracteres')
  .max(40, 'El código no puede superar los 40 caracteres')
  .regex(/^[A-Z0-9_]+$/, 'El código solo admite letras mayúsculas, números y guion bajo');

const nombreCatalogoSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(120, 'El nombre no puede superar los 120 caracteres');

/** Proyección del catálogo de ramos activos que consume `GET /ramos`. */
export const ramoSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  nombre: z.string(),
});
export type Ramo = z.infer<typeof ramoSchema>;

export const crearRamoSchema = z.object({
  codigo: codigoCatalogoSchema,
  nombre: nombreCatalogoSchema,
});
export type CrearRamoInput = z.infer<typeof crearRamoSchema>;

export const actualizarRamoSchema = z
  .object({
    nombre: nombreCatalogoSchema.optional(),
    activo: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((campo) => campo !== undefined), {
    message: 'Debe enviar al menos un campo a actualizar',
  });
export type ActualizarRamoInput = z.infer<typeof actualizarRamoSchema>;

export const ramoDetalleSchema = ramoSchema.extend({
  activo: z.boolean(),
  enUso: z.boolean().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type RamoDetalle = z.infer<typeof ramoDetalleSchema>;
