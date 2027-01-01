import { z } from 'zod';
import { ESTADOS_POLIZA } from '../constants/estados';
import { montoDecimalSchema, montoPositivoSchema, paginacionQuerySchema } from './common.schema';
import { cuotaSchema } from './cuota.schema';

export const estadoPolizaSchema = z.enum(ESTADOS_POLIZA);

/** HU-65: formato canónico del número de póliza autogenerado (`POL-AAAA-NNNNN`). */
export const FORMATO_NUMERO_POLIZA = /^POL-\d{4}-\d{5}$/;

const MAX_TEXTO_POLIZA = 2000;
const MAX_BIEN_ASEGURADO = 300;
const MAX_BENEFICIARIOS = 300;
const MAX_DEDUCIBLE = 150;

const MENSAJE_COBERTURA = 'La cobertura no puede superar los 2 000 caracteres';
const MENSAJE_CONDICIONES = 'Las condiciones no pueden superar los 2 000 caracteres';
const MENSAJE_BIEN_ASEGURADO = 'El bien asegurado no puede superar los 300 caracteres';
const MENSAJE_BENEFICIARIOS = 'Los beneficiarios no pueden superar los 300 caracteres';
const MENSAJE_DEDUCIBLE = 'El deducible no puede superar los 150 caracteres';

function textoRecortado(max: number, mensajeMaximo: string) {
  return z.string().trim().max(max, mensajeMaximo);
}

/** D17 al crear: vacío tras recortar equivale a no enviarlo. */
function textoAlCrear(max: number, mensajeMaximo: string) {
  return textoRecortado(max, mensajeMaximo)
    .transform((texto) => texto || undefined)
    .optional();
}

/** D17 al editar: vacío tras recortar es `null`, que borra el texto guardado. */
function textoAlEditar(max: number, mensajeMaximo: string) {
  return textoRecortado(max, mensajeMaximo)
    .transform((texto) => texto || null)
    .nullable();
}

const camposPoliza = {
  aseguradoraId: z.uuid('Seleccione una aseguradora'),
  ramoId: z.uuid('Seleccione un ramo'),
  primaTotal: montoPositivoSchema,
  fechaInicio: z.iso.date(),
  fechaFin: z.iso.date(),
  cobertura: textoAlCrear(MAX_TEXTO_POLIZA, MENSAJE_COBERTURA),
  condiciones: textoAlCrear(MAX_TEXTO_POLIZA, MENSAJE_CONDICIONES),
  bienAsegurado: textoAlCrear(MAX_BIEN_ASEGURADO, MENSAJE_BIEN_ASEGURADO),
  beneficiarios: textoAlCrear(MAX_BENEFICIARIOS, MENSAJE_BENEFICIARIOS),
  deducible: textoAlCrear(MAX_DEDUCIBLE, MENSAJE_DEDUCIBLE),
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

/** D9/HU-65: `strictObject` rechaza `numero` y `estado`; el caso de uso genera ambos. */
export const crearPolizaSchema = z
  .strictObject({ ...camposPoliza, clienteId: z.uuid('Seleccione un cliente') })
  .superRefine(validarFechas);
export type CrearPolizaInput = z.infer<typeof crearPolizaSchema>;

/** D11: `strictObject` rechaza `clienteId` y `estado`; el cliente no cambia. */
export const actualizarPolizaSchema = z
  .strictObject({
    ...camposPoliza,
    cobertura: textoAlEditar(MAX_TEXTO_POLIZA, MENSAJE_COBERTURA),
    condiciones: textoAlEditar(MAX_TEXTO_POLIZA, MENSAJE_CONDICIONES),
    bienAsegurado: textoAlEditar(MAX_BIEN_ASEGURADO, MENSAJE_BIEN_ASEGURADO),
    beneficiarios: textoAlEditar(MAX_BENEFICIARIOS, MENSAJE_BENEFICIARIOS),
    deducible: textoAlEditar(MAX_DEDUCIBLE, MENSAJE_DEDUCIBLE),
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

/** HU-68: enlace entre una póliza y su versión anterior o su renovación. */
export const polizaEnlaceSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
});
export type PolizaEnlace = z.infer<typeof polizaEnlaceSchema>;

/** HU-68: renovación de una póliza con nueva vigencia, prima y detalles opcionales. */
export const renovarPolizaSchema = z
  .strictObject({
    primaTotal: montoPositivoSchema,
    fechaInicio: z.iso.date(),
    fechaFin: z.iso.date(),
    cobertura: textoAlCrear(MAX_TEXTO_POLIZA, MENSAJE_COBERTURA),
    condiciones: textoAlCrear(MAX_TEXTO_POLIZA, MENSAJE_CONDICIONES),
    bienAsegurado: textoAlCrear(MAX_BIEN_ASEGURADO, MENSAJE_BIEN_ASEGURADO),
    beneficiarios: textoAlCrear(MAX_BENEFICIARIOS, MENSAJE_BENEFICIARIOS),
    deducible: textoAlCrear(MAX_DEDUCIBLE, MENSAJE_DEDUCIBLE),
  })
  .superRefine(validarFechas);
export type RenovarPolizaInput = z.infer<typeof renovarPolizaSchema>;

export const polizaSchema = z.object({
  id: z.uuid(),
  numero: z.string().min(1),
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
  bienAsegurado: z.string().nullable().optional(),
  beneficiarios: z.string().nullable().optional(),
  deducible: z.string().nullable().optional(),
  estado: estadoPolizaSchema,
  clienteNombre: z.string().optional(),
  aseguradoraNombre: z.string().optional(),
  tienePagosValidados: z.boolean(),
  /** RN-16 (D15): la póliza tiene al menos una cuota VENCIDA. */
  enMora: z.boolean(),
  /** HU-67: días calendario hasta `fechaFin` en Guayaquil (`null` si no está VIGENTE). */
  diasParaVencer: z.number().int().nullable().optional(),
  /** HU-68: enlaces a la póliza anterior y a la renovación resultante. */
  polizaAnterior: polizaEnlaceSchema.nullable().optional(),
  renovacion: polizaEnlaceSchema.nullable().optional(),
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

export const listarPolizasQuerySchema = paginacionQuerySchema
  .extend({
    clienteId: z.uuid().optional(),
    aseguradoraId: z.uuid().optional(),
    ramoId: z.uuid().optional(),
    estado: estadoPolizaSchema.optional(),
    q: z.string().trim().min(1).max(120).optional(),
    orden: z.enum(ORDENES_POLIZA).default('recientes'),
    venceEnDias: z.coerce
      .number()
      .int()
      .refine((v) => v === 30 || v === 60, { message: 'Solo se admite 30 o 60 días' })
      .optional(),
    venceDesde: z.iso.date().optional(),
    venceHasta: z.iso.date().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.venceDesde && value.venceHasta && value.venceHasta < value.venceDesde) {
      ctx.addIssue({
        code: 'custom',
        path: ['venceHasta'],
        message: 'La fecha «venceHasta» no puede ser anterior a «venceDesde»',
      });
    }
  });
export type ListarPolizasQuery = z.infer<typeof listarPolizasQuerySchema>;

export const MAX_TAMANO_ARCHIVO_BYTES = 5 * 1024 * 1024;

export const TIPOS_MIME_DOCUMENTO_POLIZA = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export type TipoMimeDocumentoPoliza = (typeof TIPOS_MIME_DOCUMENTO_POLIZA)[number];

export const tipoMimeDocumentoPolizaSchema = z.enum(TIPOS_MIME_DOCUMENTO_POLIZA);

export const documentoPolizaSchema = z.object({
  id: z.uuid(),
  polizaId: z.uuid(),
  nombreOriginal: z.string().trim().min(1).max(255),
  tipoMime: tipoMimeDocumentoPolizaSchema,
  tamanoBytes: z
    .number()
    .int()
    .positive('El tamaño del archivo debe ser mayor que cero')
    .max(MAX_TAMANO_ARCHIVO_BYTES, 'El archivo no puede superar los 5 MB'),
  activo: z.boolean(),
  creadoEn: z.iso.datetime(),
});
export type DocumentoPoliza = z.infer<typeof documentoPolizaSchema>;
