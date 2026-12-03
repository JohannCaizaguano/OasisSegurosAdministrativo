import type { HojaLeida } from '../../domain/filas';
import type { FormatoPlantilla, HojaPlantilla } from '../../domain/plantilla';

export const LECTOR_HOJAS = Symbol('LectorHojasPort');

export interface ArchivoImportado {
  nombre: string;
  contenido: Buffer;
}

/**
 * Único puerto que conoce SheetJS (D9): el archivo vive en memoria y nunca toca el disco.
 * `leer` comprueba la firma, rechaza macros y no evalúa fórmulas.
 */
export interface LectorHojasPort {
  leer(archivo: ArchivoImportado): Promise<HojaLeida>;
  /** Serializa las hojas de la plantilla en el formato pedido (D11). */
  escribir(hojas: readonly HojaPlantilla[], formato: FormatoPlantilla): Promise<Buffer>;
}
