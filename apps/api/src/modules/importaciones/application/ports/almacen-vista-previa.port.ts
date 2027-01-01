import { z } from 'zod';
import {
  errorImportacionSchema,
  filaClienteImportacionSchema,
  filaPagoAseguradoraSchema,
  filaPolizaImportacionSchema,
} from '@oasis/shared';

export const ALMACEN_VISTA_PREVIA = Symbol('AlmacenVistaPreviaPort');

const datosComunes = {
  usuarioId: z.uuid(),
  archivoNombre: z.string().min(1),
  total: z.number().int().nonnegative(),
  errores: z.array(errorImportacionSchema),
};

function filaValidada<T extends z.ZodType>(datos: T) {
  return z.object({
    fila: z.number().int().positive(),
    datos,
  });
}

/**
 * D9: la vista previa se guarda serializada en Redis con el `usuarioId` que la pidió y las filas
 * con su número de fila, que la respuesta pública no repite.
 */
export const vistaPreviaGuardadaSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('CLIENTES'),
    ...datosComunes,
    validas: z.array(filaValidada(filaClienteImportacionSchema)),
  }),
  z.object({
    tipo: z.literal('POLIZAS'),
    ...datosComunes,
    validas: z.array(filaValidada(filaPolizaImportacionSchema)),
  }),
  z.object({
    tipo: z.literal('PAGOS_ASEGURADORA'),
    ...datosComunes,
    aseguradoraId: z.uuid(),
    validas: z.array(filaValidada(filaPagoAseguradoraSchema)),
  }),
]);

export type VistaPreviaGuardada = z.infer<typeof vistaPreviaGuardadaSchema>;

export interface AlmacenVistaPreviaPort {
  guardar(id: string, vista: VistaPreviaGuardada): Promise<void>;
  /** `null` si la llave venció, no existe o su contenido no es una vista previa válida. */
  leer(id: string): Promise<VistaPreviaGuardada | null>;
  /**
   * Lee y borra la vista en una sola operación atómica: solo un llamador la obtiene. `null` si ya
   * no existe o no es válida.
   */
  tomar(id: string): Promise<VistaPreviaGuardada | null>;
}
