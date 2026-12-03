import type { TipoImportacion } from '@oasis/shared';

import { plantillaDe, type FormatoPlantilla } from '../../domain/plantilla';
import type { LectorHojasPort } from '../ports/lector-hojas.port';

export interface PlantillaGenerada {
  nombre: string;
  tipoMime: string;
  contenido: Buffer;
}

/** D11: encabezados, fila de ejemplo y, en .xlsx, una hoja «Instrucciones» generada con SheetJS. */
export class GenerarPlantillaUseCase {
  constructor(private readonly lector: LectorHojasPort) {}

  async ejecutar(tipo: TipoImportacion, formato: FormatoPlantilla): Promise<PlantillaGenerada> {
    const plantilla = plantillaDe(tipo, formato);
    return {
      nombre: plantilla.nombre,
      tipoMime: plantilla.tipoMime,
      contenido: await this.lector.escribir(plantilla.hojas, formato),
    };
  }
}
