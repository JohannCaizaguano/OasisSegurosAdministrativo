import { z } from 'zod';
import { ESTADOS_POLIZA } from '../constants/estados';
import { montoDecimalSchema, montoPositivoSchema, paginacionQuerySchema } from './common.schema';
import { cuotaSchema } from './cuota.schema';

export const estadoPolizaSchema = z.enum(ESTADOS_POLIZA);

const MAX_TEXTO_POLIZA = 2000;

const MENSAJE_COBERTURA = 'La cobertura no puede superar los 2 000 caracteres';
const MENSAJE_CONDICIONES = 'Las condiciones no pueden superar los 2 000 caracteres';

function textoRecortado(mensajeMaximo: string) {
  return z.string().trim().max(MAX_TEXTO_POLIZA, mensajeMaximo);
}

/** D17 al crear: vacío tras recortar equivale a no enviarlo. */
function textoAlCrear(mensajeMaximo: string) {
  return textoRecortado(mensajeMaximo)
    .transform((texto) => texto || undefined)
    .optional();
}

/** D17 al editar: vacío tras recortar es `null`, que borra el texto guardado. */
function textoAlEditar(mensajeMaximo: string) {
  return textoRecortado(mensajeMaximo)
    .transform((texto) => texto || null)
    .nullable();
}

const camposPoliza = {
  numero: z.string().trim().min(1, 'El número es obligatorio').max(50),
  aseguradoraId: z.uuid('Seleccione una aseguradora'),
  ramoId: z.uuid('Seleccione un ramo'),
  primaTotal: montoPositivoSchema,
  fechaInicio: z.iso.date(),
  fechaFin: z.iso.date(),
  cobertura: textoAlCrear(MENSAJE_COBERTURA),
  condiciones: textoAlCrear(MENSAJE_CONDICIONES),
};

/** D11: la fila de importación de pólizas reutiliza esta validación al reemplazar sus fechas. */
export function validarFechas(
  value: { fechaInicio?: string; fechaFin?: string },
  ctx: z.RefinementCtx,
): void {
  if (value.fechaInicio && value.fechaFin && value.fechaFin <= value.fechaInicio) {
    ctx.addIssue({
      code: 'custom',
      path: ['fechaFin'],
      message: 'La fecha de fin debe ser posterior a la de inicio',
    });
  }
}

/** D9: sin `estado` (el caso de uso crea VIGENTE) y con `ramoId` del catálogo. */
export const crearPolizaSchema = z
  .object({ ...camposPoliza, clienteId: z.uuid('Seleccione un cliente') })
  .superRefine(validarFechas);
export type CrearPolizaInput = z.infer<typeof crearPolizaSchema>;

/** D11: `strictObject` rechaza `clienteId` y `estado`; el cliente no cambia. */
export const actualizarPolizaSchema = z
  .strictObject({
    ...camposPoliza,
    cobertura: textoAlEditar(MENSAJE_COBERTURA),
    condiciones: textoAlEditar(MENSAJE_CONDICIONES),
  })
  .partial()
  .superRefine(validarFechas)
  .refine((value) => Object.values(value).some((campo) => campo !== undefined), {
    message: 'Debe enviar al menos un campo',
  });
export type ActualizarPolizaInput = z.infer<typeof actualizarPolizaSchema>;

/** D12: solo se puede pasar de VIGENTE a uno de los dos estados terminales. */
export const cambiarEstadoPolizaSchema = z.object({
  estado: z.enum(['VENCIDA', 'CANCELADA']),
});
export type CambiarEstadoPolizaInput = z.infer<typeof cambiarEstadoPolizaSchema>;

export const polizaSchema = z.object({
  id: z.uuid(),
  ...camposPoliza,
  clienteId: z.uuid(),
  // Nombre del ramo ya resuelto por el API, para pintarlo sin otra consulta.
  ramo: z.string(),
  // Código estable del ramo: la SPA elige el ícono por él, no por el nombre.
  ramoCodigo: z.string(),
  // La respuesta refleja lo guardado; la prima positiva se exige en la entrada.
  primaTotal: montoDecimalSchema,
  /** D6 de S6: prima total menos lo pagado y validado (ADR-020). */
  saldo: montoDecimalSchema,
  cobertura: z.string().nullable(),
  condiciones: z.string().nullable(),
  estado: estadoPolizaSchema,
  clienteNombre: z.string().optional(),
  aseguradoraNombre: z.string().optional(),
  tienePagosValidados: z.boolean(),
  /** RN-16 (D15): la póliza tiene al menos una cuota VENCIDA. */
  enMora: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Poliza = z.infer<typeof polizaSchema>;

const proximaCuotaSchema = z.object({
  numero: z.number().int().positive(),
  valor: montoDecimalSchema,
  fechaVencimiento: z.iso.date(),
});

const cuotaVencidaSchema = z.object({
  numero: z.number().int().positive(),
  pendiente: montoDecimalSchema,
  fechaVencimiento: z.iso.date(),
});

/** D25: la póliza del portal con la próxima cuota y la más antigua vencida, o `null`. */
export const misPolizaSchema = polizaSchema.extend({
  proximaCuota: proximaCuotaSchema.nullable(),
  cuotaVencida: cuotaVencidaSchema.nullable(),
});
export type MisPoliza = z.infer<typeof misPolizaSchema>;

/** D19: el detalle del portal suma el plan de cuotas a la póliza. */
export const miPolizaDetalleSchema = misPolizaSchema.extend({
  cuotas: z.array(cuotaSchema),
});
export type MiPolizaDetalle = z.infer<typeof miPolizaDetalleSchema>;

export const ORDENES_POLIZA = ['recientes', 'fechaFinAsc', 'fechaFinDesc'] as const;
export type OrdenPoliza = (typeof ORDENES_POLIZA)[number];

export const listarPolizasQuerySchema = paginacionQuerySchema.extend({
  clienteId: z.uuid().optional(),
  aseguradoraId: z.uuid().optional(),
  estado: estadoPolizaSchema.optional(),
  q: z.string().trim().min(1).max(120).optional(),
  orden: z.enum(ORDENES_POLIZA).default('recientes'),
});
export type ListarPolizasQuery = z.infer<typeof listarPolizasQuerySchema>;
