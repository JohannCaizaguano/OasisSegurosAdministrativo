import { z } from 'zod';

const codigoMetodoPagoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, 'El código debe tener al menos 2 caracteres')
  .max(40, 'El código no puede superar los 40 caracteres')
  .regex(/^[A-Z0-9_]+$/, 'El código solo admite letras mayúsculas, números y guion bajo');

const nombreMetodoPagoSchema = z
  .string()
  .trim()
  .min(2, 'El nombre debe tener al menos 2 caracteres')
  .max(120, 'El nombre no puede superar los 120 caracteres');

export const crearMetodoPagoSchema = z.object({
  codigo: codigoMetodoPagoSchema,
  nombre: nombreMetodoPagoSchema,
});
export type CrearMetodoPagoInput = z.infer<typeof crearMetodoPagoSchema>;

export const actualizarMetodoPagoSchema = z
  .object({
    nombre: nombreMetodoPagoSchema.optional(),
    activo: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((campo) => campo !== undefined), {
    message: 'Debe enviar al menos un campo a actualizar',
  });
export type ActualizarMetodoPagoInput = z.infer<typeof actualizarMetodoPagoSchema>;

export const metodoPagoDetalleSchema = z.object({
  id: z.uuid(),
  codigo: z.string().min(1),
  nombre: z.string().min(1),
  activo: z.boolean(),
  enUso: z.boolean().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type MetodoPagoDetalle = z.infer<typeof metodoPagoDetalleSchema>;
