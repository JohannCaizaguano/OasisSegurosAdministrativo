import { z } from 'zod';
import { TIPOS_IMPORTACION, type TipoIdentificacion } from '../constants/estados';
import { ddmmaaaaAISO, serieExcelAISO } from '../dominio/fechas';
import { validarIdentificacion } from '../validacion/identificacion';
import { normalizarMontoImportado } from '../validacion/montos';
import { crearClienteSchema } from './cliente.schema';
import { montoPositivoSchema, paginacionQuerySchema } from './common.schema';
import { MAX_CUOTAS_PLAN } from './cuota.schema';
import { validarPagosLoteRespuestaSchema } from './pago.schema';
import { crearPolizaSchema, validarFechas } from './poliza.schema';

export const tipoImportacionSchema = z.enum(TIPOS_IMPORTACION);

const FORMATO_DIA_MES_ANIO = /^\d{2}\/\d{2}\/\d{4}$/;
/** Último serie de Excel con fecha válida (9999-12-31). */
const SERIE_EXCEL_MAXIMA = 2_958_465;

/** D11: la fecha de la plantilla puede venir como dd/mm/aaaa, ISO o número de serie de Excel. */
const fechaImportada = z.preprocess((valor) => {
  if (
    typeof valor === 'number' &&
    Number.isInteger(valor) &&
    valor > 0 &&
    valor <= SERIE_EXCEL_MAXIMA
  ) {
    return serieExcelAISO(valor);
  }
  if (typeof valor === 'string' && FORMATO_DIA_MES_ANIO.test(valor.trim())) {
    return ddmmaaaaAISO(valor.trim());
  }
  return valor;
}, z.iso.date());

const montoImportado = z.preprocess(normalizarMontoImportado, montoPositivoSchema);

const numeroCuotasImportado = z.preprocess(
  (valor) => (valor === '' || valor === null ? undefined : valor),
  z.coerce
    .number()
    .int('El número de cuotas debe ser un entero')
    .min(1, 'La póliza necesita al menos una cuota')
    .max(MAX_CUOTAS_PLAN, `El plan admite hasta ${MAX_CUOTAS_PLAN} cuotas`)
    .default(1),
);

/** En la plantilla de pólizas no hay columna de tipo: la longitud de la identificación lo decide. */
function tipoDeIdentificacion(valor: string): TipoIdentificacion {
  if (/^\d{10}$/.test(valor)) return 'CEDULA';
  if (/^\d{13}$/.test(valor)) return 'RUC';
  return 'PASAPORTE';
}

const identificacionClienteImportadaSchema = z
  .string()
  .trim()
  .min(5, 'Identificación demasiado corta')
  .max(20, 'Identificación demasiado larga')
  .superRefine((valor, ctx) => {
    const mensaje = validarIdentificacion(tipoDeIdentificacion(valor), valor);
    if (mensaje) {
      ctx.addIssue({ code: 'custom', message: mensaje });
    }
  });

const rucAseguradoraSchema = z
  .string()
  .trim()
  .superRefine((valor, ctx) => {
    const mensaje = validarIdentificacion('RUC', valor);
    if (mensaje) {
      ctx.addIssue({ code: 'custom', message: mensaje });
    }
  });

const ramoImportadoSchema = z
  .string()
  .trim()
  .min(1, 'El ramo es obligatorio')
  .max(120, 'El ramo no puede superar los 120 caracteres');

/**
 * HU-34 (D11): la fila de clientes es el alta manual tal cual, con RN-11 y la normalización de la
 * identificación incluidas.
 */
export const filaClienteImportacionSchema = crearClienteSchema;
export type FilaClienteImportacion = z.infer<typeof filaClienteImportacionSchema>;

// Zod 4 no deja usar `omit` sobre un objeto con refinamientos: los campos que no van en la
// plantilla (los ids y los que tienen otra forma en el archivo) se quitan por desestructuración.
const {
  clienteId: _clienteId,
  aseguradoraId: _aseguradoraId,
  ramoId: _ramoId,
  fechaInicio: _fechaInicio,
  fechaFin: _fechaFin,
  primaTotal: _primaTotal,
  ...camposDelAlta
} = crearPolizaSchema.shape;

/** HU-34 (D11): la fila de pólizas conserva las reglas del alta y suma las columnas del archivo. */
export const filaPolizaImportacionSchema = z
  .object({
    ...camposDelAlta,
    identificacionCliente: identificacionClienteImportadaSchema,
    rucAseguradora: rucAseguradoraSchema,
    ramo: ramoImportadoSchema,
    fechaInicio: fechaImportada,
    fechaFin: fechaImportada,
    primaTotal: montoImportado,
    numeroCuotas: numeroCuotasImportado,
  })
  .superRefine(validarFechas);
export type FilaPolizaImportacion = z.infer<typeof filaPolizaImportacionSchema>;

/** HU-50 (RN-23): pólizas candidatas cuando la fila de pago coincide con más de una póliza. */
export const polizaCandidataImportacionSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  fechaInicio: z.string(),
  fechaFin: z.string(),
  primaTotal: z.string(),
});
export type PolizaCandidataImportacion = z.infer<typeof polizaCandidataImportacionSchema>;

/** HU-50: fila de pagos notificados por la aseguradora. */
export const filaPagoAseguradoraSchema = z.object({
  identificacionCliente: z
    .string()
    .trim()
    .min(1, 'La identificación del cliente es obligatoria')
    .max(20, 'Identificación demasiado larga'),
  ramo: ramoImportadoSchema,
  fechaCobro: fechaImportada,
  monto: montoImportado,
  referencia: z
    .string()
    .trim()
    .min(1, 'La referencia es obligatoria')
    .max(100, 'La referencia no puede superar los 100 caracteres'),
  candidatas: z.array(polizaCandidataImportacionSchema).optional(),
});
export type FilaPagoAseguradora = z.infer<typeof filaPagoAseguradoraSchema>;

/** Una fila válida de la vista previa: el API envía clientes, pólizas o pagos de aseguradora. */
export const filaImportacionSchema = z.union([
  filaClienteImportacionSchema,
  filaPolizaImportacionSchema,
  filaPagoAseguradoraSchema,
]);
export type FilaImportacion = z.infer<typeof filaImportacionSchema>;

/** D9: error de una fila, con la columna del archivo que lo provoca. */
export const errorImportacionSchema = z.object({
  fila: z.number().int().positive(),
  /** Puede ir vacía cuando el error es de la fila entera (por ejemplo, «Ya existe»). */
  columna: z.string(),
  mensaje: z.string().min(1),
});
export type ErrorImportacion = z.infer<typeof errorImportacionSchema>;

/** D9 y HU-50: respuesta de `POST /importaciones/vista-previa`; el id se confirma dentro de 30 minutos. */
export const vistaPreviaImportacionSchema = z.object({
  id: z.uuid(),
  total: z.number().int().nonnegative(),
  validas: z.array(filaImportacionSchema),
  errores: z.array(errorImportacionSchema),
  aseguradoraId: z.uuid().optional(),
  resoluciones: z.record(z.string(), z.uuid()).optional(),
});
export type VistaPreviaImportacion = z.infer<typeof vistaPreviaImportacionSchema>;

/** HU-50: parámetros opcionales al solicitar la vista previa de importación. */
export const vistaPreviaImportacionQuerySchema = z.object({
  tipo: tipoImportacionSchema,
  aseguradoraId: z.uuid().optional(),
});
export type VistaPreviaImportacionQuery = z.infer<typeof vistaPreviaImportacionQuerySchema>;

/** HU-50: cuerpo de confirmación de importación, con aseguradora y resoluciones RN-23 opcionales. */
export const confirmarImportacionSchema = z.object({
  aseguradoraId: z.uuid().optional(),
  resoluciones: z.record(z.string(), z.uuid()).optional(),
});
export type ConfirmarImportacionInput = z.infer<typeof confirmarImportacionSchema>;

/** HU-50: confirmación explícita para validar en bloque los pagos de una carga importada. */
export const validarCargaSchema = z.object({
  confirmado: z.literal(true, {
    error: 'Debe confirmar la validación de la carga para continuar',
  }),
});
export type ValidarCargaInput = z.infer<typeof validarCargaSchema>;

/** HU-50: alineado con `validarPagosLoteRespuestaSchema` de `pago.schema.ts`. */
export const resultadoValidacionCargaSchema = validarPagosLoteRespuestaSchema;
export type ResultadoValidacionCarga = z.infer<typeof resultadoValidacionCargaSchema>;

/** D10: la importación confirmada, con sus conteos y el resumen libre que guarda la tabla. */
export const resumenImportacionSchema = z.object({
  id: z.uuid(),
  tipo: tipoImportacionSchema,
  archivoNombre: z.string().min(1),
  totalFilas: z.number().int().nonnegative(),
  importadas: z.number().int().nonnegative(),
  conError: z.number().int().nonnegative(),
  creadoEn: z.iso.datetime(),
  resumen: z.unknown(),
});
export type ResumenImportacion = z.infer<typeof resumenImportacionSchema>;

export const listarImportacionesQuerySchema = paginacionQuerySchema.extend({
  tipo: tipoImportacionSchema.optional(),
});
export type ListarImportacionesQuery = z.infer<typeof listarImportacionesQuerySchema>;

export const importacionResumenSchema = z.object({
  id: z.uuid(),
  tipo: tipoImportacionSchema,
  nombreArchivo: z.string().min(1),
  totalFilas: z.number().int().nonnegative(),
  exitosas: z.number().int().nonnegative(),
  fallidas: z.number().int().nonnegative(),
  creadoEn: z.iso.datetime(),
  usuarioNombre: z.string(),
});
export type ImportacionResumen = z.infer<typeof importacionResumenSchema>;
