import { z } from 'zod';
import { rolSchema } from '../constants/roles';

export const loginSchema = z.object({
  email: z.email('Correo electrónico inválido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const usuarioSesionSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  rol: rolSchema,
  nombre: z.string().min(1),
  cargo: z.string().trim().max(60).nullable().optional(),
  clienteId: z.uuid().nullish(),
});

export type UsuarioSesion = z.infer<typeof usuarioSesionSchema>;

/**
 * `GET /auth/me` (D2 y D4 de S6): la SPA decide con estos avisos si manda a cambiar la contraseña,
 * a aceptar la política o al inicio.
 */
export const sesionActualSchema = usuarioSesionSchema.extend({
  debeCambiarContrasena: z.boolean(),
  politicaPendiente: z.boolean(),
  politicaAceptadaEn: z.iso.datetime().nullable(),
});

export type SesionActual = z.infer<typeof sesionActualSchema>;

export const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
  usuario: usuarioSesionSchema,
});

export type LoginResponse = z.infer<typeof loginResponseSchema>;

/** Política de contraseñas (HU-06): el backlog exige 8 caracteres; 128 acota el costo de argon2. */
export const contrasenaSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(128, 'La contraseña admite como máximo 128 caracteres');

export const cambiarContrasenaSchema = z
  .object({
    actual: z.string().min(1, 'Ingrese su contraseña actual').max(128),
    nueva: contrasenaSchema,
  })
  .refine((datos) => datos.nueva !== datos.actual, {
    path: ['nueva'],
    message: 'La nueva contraseña debe ser distinta de la actual',
  });

export type CambiarContrasenaInput = z.infer<typeof cambiarContrasenaSchema>;

export const actualizarMiPerfilPersonalSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(120, 'El nombre no puede superar los 120 caracteres'),
  cargo: z
    .string()
    .trim()
    .max(60, 'El cargo no puede superar los 60 caracteres')
    .nullable()
    .optional(),
});
export type ActualizarMiPerfilPersonalInput = z.infer<typeof actualizarMiPerfilPersonalSchema>;

export const sesionActivaSchema = z.object({
  sid: z.string().min(1),
  ipRed: z.string().nullable(),
  dispositivo: z.string().nullable(),
  creadaEn: z.iso.datetime(),
  ultimaActividadEn: z.iso.datetime(),
  esActual: z.boolean(),
});
export type SesionActiva = z.infer<typeof sesionActivaSchema>;
