import { z } from 'zod';
import {
  FILTROS_ESTADO_CLIENTE,
  TIPOS_IDENTIFICACION,
  type TipoIdentificacion,
} from '../constants/estados';
import { normalizarIdentificacion, validarIdentificacion } from '../validacion/identificacion';
import { paginacionQuerySchema, vacioComoAusente } from './common.schema';
import { estadoCuentaSchema } from './usuario.schema';

export const tipoIdentificacionSchema = z.enum(TIPOS_IDENTIFICACION);

export const filtroEstadoClienteSchema = z.enum(FILTROS_ESTADO_CLIENTE);

const clienteBaseSchema = z.object({
  tipoIdentificacion: tipoIdentificacionSchema,
  identificacion: z
    .string()
    .trim()
    .min(5, 'Identificación demasiado corta')
    .max(20, 'Identificación demasiado larga'),
  nombres: z.preprocess(
    vacioComoAusente,
    z.string().trim().min(1, 'Los nombres son obligatorios').max(120).optional(),
  ),
  apellidos: z.preprocess(
    vacioComoAusente,
    z.string().trim().min(1, 'Los apellidos son obligatorios').max(120).optional(),
  ),
  razonSocial: z.preprocess(
    vacioComoAusente,
    z.string().trim().min(1, 'La razón social es obligatoria').max(200).optional(),
  ),
  email: z.email('Correo electrónico inválido'),
  telefono: z.preprocess(
    vacioComoAusente,
    z.string().trim().min(7, 'El teléfono debe tener al menos 7 caracteres').max(20).optional(),
  ),
  direccion: z.preprocess(
    vacioComoAusente,
    z
      .string()
      .trim()
      .max(250, 'La dirección no puede superar los 250 caracteres')
      .nullable()
      .optional(),
  ),
  contactoAlterno: z.preprocess(
    vacioComoAusente,
    z
      .string()
      .trim()
      .max(150, 'El contacto alterno no puede superar los 150 caracteres')
      .nullable()
      .optional(),
  ),
  representanteLegal: z.preprocess(
    vacioComoAusente,
    z
      .string()
      .trim()
      .max(150, 'El representante legal no puede superar los 150 caracteres')
      .nullable()
      .optional(),
  ),
});

function validarNombrePersona(
  value: {
    tipoIdentificacion?: string;
    nombres?: string;
    apellidos?: string;
    razonSocial?: string;
  },
  ctx: z.RefinementCtx,
) {
  if (value.tipoIdentificacion === 'RUC') {
    if (!value.razonSocial) {
      ctx.addIssue({
        code: 'custom',
        path: ['razonSocial'],
        message: 'La razón social es obligatoria',
      });
    }
    return;
  }
  if (!value.nombres) {
    ctx.addIssue({
      code: 'custom',
      path: ['nombres'],
      message: 'Los nombres son obligatorios',
    });
  }
  if (!value.apellidos) {
    ctx.addIssue({
      code: 'custom',
      path: ['apellidos'],
      message: 'Los apellidos son obligatorios',
    });
  }
}

interface IdentificacionCampos {
  tipoIdentificacion: TipoIdentificacion;
  identificacion: string;
}

function normalizarIdentificacionDeCliente<T extends IdentificacionCampos>(value: T): T {
  return {
    ...value,
    identificacion: normalizarIdentificacion(value.tipoIdentificacion, value.identificacion),
  };
}

function validarIdentificacionDeCliente(value: IdentificacionCampos, ctx: z.RefinementCtx) {
  const mensaje = validarIdentificacion(value.tipoIdentificacion, value.identificacion);
  if (mensaje) {
    ctx.addIssue({ code: 'custom', path: ['identificacion'], message: mensaje });
  }
}

// Las validaciones cruzadas corren aunque fallen otros campos, para que el formulario reciba todos
// los errores de una vez; solo se omiten si fallan los campos que leen.
const sinErroresEn =
  (...campos: string[]) =>
  (payload: z.core.ParsePayload) =>
    !payload.issues.some((issue) => campos.includes(String(issue.path?.[0])));

export const crearClienteSchema = clienteBaseSchema
  .superRefine(validarNombrePersona, { when: sinErroresEn('tipoIdentificacion') })
  .superRefine(
    (value, ctx) => validarIdentificacionDeCliente(normalizarIdentificacionDeCliente(value), ctx),
    { when: sinErroresEn('tipoIdentificacion', 'identificacion') },
  )
  .transform(normalizarIdentificacionDeCliente);
export type CrearClienteInput = z.infer<typeof crearClienteSchema>;

export const actualizarClienteSchema = clienteBaseSchema
  .partial()
  .transform((value) =>
    value.tipoIdentificacion && value.identificacion
      ? normalizarIdentificacionDeCliente({
          ...value,
          tipoIdentificacion: value.tipoIdentificacion,
          identificacion: value.identificacion,
        })
      : value,
  )
  .refine((value) => Object.values(value).some((campo) => campo !== undefined), {
    message: 'Debe enviar al menos un campo a actualizar',
  })
  .superRefine((value, ctx) => {
    // Si llega un solo campo, el caso de uso valida contra el valor guardado (T7).
    if (value.tipoIdentificacion && value.identificacion) {
      validarIdentificacionDeCliente(
        { tipoIdentificacion: value.tipoIdentificacion, identificacion: value.identificacion },
        ctx,
      );
    }
  });
export type ActualizarClienteInput = z.infer<typeof actualizarClienteSchema>;

export const clienteSchema = clienteBaseSchema.extend({
  id: z.uuid(),
  activo: z.boolean(),
  tienePolizas: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Cliente = z.infer<typeof clienteSchema>;

/** D7 de S6: la cuenta del cliente en su ficha; `null` si todavía no tiene. */
export const cuentaDeClienteSchema = z.object({
  estado: estadoCuentaSchema,
  email: z.email(),
});
export type CuentaDeCliente = z.infer<typeof cuentaDeClienteSchema>;

/** `GET /clientes/:id` (D7): la ficha suma la cuenta a los datos del cliente. */
export const clienteDetalleSchema = clienteSchema.extend({
  cuenta: cuentaDeClienteSchema.nullable(),
});
export type ClienteDetalle = z.infer<typeof clienteDetalleSchema>;

export const listarClientesQuerySchema = paginacionQuerySchema.extend({
  q: z.string().trim().min(1).max(120).optional(),
  tipoIdentificacion: tipoIdentificacionSchema.optional(),
  estado: filtroEstadoClienteSchema.default('ACTIVOS'),
});
export type ListarClientesQuery = z.infer<typeof listarClientesQuerySchema>;

export const crearNotaClienteSchema = z.object({
  contenido: z
    .string()
    .trim()
    .min(1, 'La nota no puede estar vacía')
    .max(500, 'La nota no puede superar los 500 caracteres'),
});
export type CrearNotaClienteInput = z.infer<typeof crearNotaClienteSchema>;

export const notaClienteSchema = z.object({
  id: z.uuid(),
  clienteId: z.uuid(),
  autorId: z.uuid().nullable().optional(),
  autorNombre: z.string().nullable().optional(),
  contenido: z.string().min(1).max(500),
  creadoEn: z.iso.datetime(),
});
export type NotaCliente = z.infer<typeof notaClienteSchema>;

export const actualizarMiContactoClienteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Correo electrónico inválido')),
  telefono: z
    .string()
    .trim()
    .min(7, 'El teléfono debe tener al menos 7 caracteres')
    .max(20, 'El teléfono no puede superar los 20 caracteres'),
  direccion: z
    .string()
    .trim()
    .max(250, 'La dirección no puede superar los 250 caracteres')
    .nullable()
    .optional(),
});
export type ActualizarMiContactoClienteInput = z.infer<typeof actualizarMiContactoClienteSchema>;
