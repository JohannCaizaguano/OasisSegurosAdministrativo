import { z } from 'zod';
import { ESTADOS_CUENTA } from '../constants/estados';
import { rolSchema } from '../constants/roles';
import { contrasenaSchema } from './auth.schema';
import { paginacionQuerySchema, respuestaPaginadaSchema, vacioComoAusente } from './common.schema';

export const ROLES_PERSONAL = ['ADMIN', 'OPERADOR'] as const;
export type RolPersonal = (typeof ROLES_PERSONAL)[number];

export const rolPersonalSchema = z.enum(ROLES_PERSONAL);

const emailNormalizadoSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Correo electrónico inválido'));

const cargoSchema = z
  .string()
  .trim()
  .max(60, 'El cargo no puede superar los 60 caracteres')
  .nullable()
  .optional();

export const crearUsuarioSchema = z.object({
  email: emailNormalizadoSchema,
  nombre: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120),
  rol: rolPersonalSchema,
  cargo: cargoSchema,
});
export type CrearUsuarioInput = z.infer<typeof crearUsuarioSchema>;

export const actualizarUsuarioSchema = z
  .object({
    nombre: z
      .string()
      .trim()
      .min(2, 'El nombre debe tener al menos 2 caracteres')
      .max(120)
      .optional(),
    email: emailNormalizadoSchema.optional(),
    rol: rolPersonalSchema.optional(),
    cargo: cargoSchema,
  })
  .strict()
  .refine((value) => Object.values(value).some((campo) => campo !== undefined), {
    message: 'Debe enviar al menos un campo a actualizar',
  });
export type ActualizarUsuarioInput = z.infer<typeof actualizarUsuarioSchema>;

export const corregirCorreoSchema = z.object({
  email: emailNormalizadoSchema,
});
export type CorregirCorreoInput = z.infer<typeof corregirCorreoSchema>;

export const usuarioSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  nombre: z.string().min(1),
  rol: rolSchema,
  cargo: cargoSchema,
  activo: z.boolean(),
  ultimoIngresoEn: z.string().nullable().optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Usuario = z.infer<typeof usuarioSchema>;

export const ORDENAR_USUARIOS_POR = ['nombre', 'ultimoIngresoEn', 'createdAt'] as const;
export type OrdenarUsuariosPor = (typeof ORDENAR_USUARIOS_POR)[number];

export const DIRECCIONES_ORDEN = ['asc', 'desc'] as const;
export type DireccionOrden = (typeof DIRECCIONES_ORDEN)[number];

/** HU-62: filtros de ordenamiento para el listado de usuarios del personal. */
export const listarUsuariosQuerySchema = z.object({
  ordenarPor: z.enum(ORDENAR_USUARIOS_POR).optional(),
  direccion: z.enum(DIRECCIONES_ORDEN).optional(),
});
export type ListarUsuariosQuery = z.infer<typeof listarUsuariosQuerySchema>;

export const usuarioCreadoSchema = z.object({
  usuario: usuarioSchema,
  contrasenaTemporal: contrasenaSchema,
});
export type UsuarioCreado = z.infer<typeof usuarioCreadoSchema>;

export const contrasenaTemporalSchema = z.object({ contrasenaTemporal: contrasenaSchema });
export type ContrasenaTemporal = z.infer<typeof contrasenaTemporalSchema>;

export const estadoCuentaSchema = z.enum(ESTADOS_CUENTA);

/**
 * HU-05 (D1): el ADMIN crea la cuenta sin dictar contraseña; el correo alternativo es opcional y,
 * si falta, se usa el del cliente.
 */
export const crearCuentaClienteSchema = z.object({
  email: z.preprocess(
    vacioComoAusente,
    z.string().trim().toLowerCase().pipe(z.email('Correo electrónico inválido')).optional(),
  ),
});
export type CrearCuentaClienteInput = z.infer<typeof crearCuentaClienteSchema>;

/** D1: la contraseña temporal se responde una sola vez, junto con el resultado del correo. */
export const cuentaClienteRespuestaSchema = z.object({
  usuario: usuarioSchema,
  contrasenaTemporal: contrasenaSchema,
  correoEnviado: z.boolean(),
});
export type CuentaClienteRespuesta = z.infer<typeof cuentaClienteRespuestaSchema>;

const booleanoQuerySchema = z.preprocess((valor) => {
  if (valor === '' || valor === undefined) return undefined;
  if (valor === true || valor === 'true') return true;
  if (valor === false || valor === 'false') return false;
  return valor;
}, z.boolean().optional());

/** HU-60 / HU-62: listado paginado de cuentas de clientes (solo ADMIN). */
export const listarCuentasClienteQuerySchema = paginacionQuerySchema.extend({
  q: z.preprocess(vacioComoAusente, z.string().trim().min(1).max(120).optional()),
  activo: booleanoQuerySchema,
  ordenarPor: z.enum(ORDENAR_USUARIOS_POR).optional(),
  direccion: z.enum(DIRECCIONES_ORDEN).optional(),
});
export type ListarCuentasClienteQuery = z.infer<typeof listarCuentasClienteQuerySchema>;

export const cuentaClienteItemSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  nombre: z.string().min(1),
  activo: z.boolean(),
  debeCambiarContrasena: z.boolean(),
  clienteId: z.uuid(),
  clienteNombre: z.string().min(1),
  clienteIdentificacion: z.string().min(1),
  clienteActivo: z.boolean(),
  ultimoIngresoEn: z.string().nullable().optional(),
  createdAt: z.iso.datetime(),
});
export type CuentaClienteItem = z.infer<typeof cuentaClienteItemSchema>;

export const listarCuentasClienteRespuestaSchema = respuestaPaginadaSchema(cuentaClienteItemSchema);
export type ListarCuentasClienteRespuesta = z.infer<typeof listarCuentasClienteRespuestaSchema>;

/** HU-60: la contraseña temporal tras restablecer se entrega una sola vez junto al envío de correo. */
export const restablecerContrasenaClienteRespuestaSchema = z.object({
  contrasenaTemporal: z.string().min(1),
  correoEnviado: z.boolean(),
});
export type RestablecerContrasenaClienteRespuesta = z.infer<
  typeof restablecerContrasenaClienteRespuestaSchema
>;
