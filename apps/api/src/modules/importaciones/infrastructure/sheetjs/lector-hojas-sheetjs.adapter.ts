import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';

import type { LectorHojasPort, ArchivoImportado } from '../../application/ports/lector-hojas.port';
import { archivoInvalido } from '../../domain/errores';
import type { HojaLeida } from '../../domain/filas';
import type { FormatoPlantilla, HojaPlantilla } from '../../domain/plantilla';

/** D9: se leen a lo sumo la cabecera y 5 000 filas de datos; más se detecta con `!fullref`. */
const FILAS_LEIDAS = 5001;

const OPCIONES_LECTURA: XLSX.ParsingOptions = {
  cellFormula: false,
  cellHTML: false,
  sheetRows: FILAS_LEIDAS,
  raw: true,
};

const FIRMA_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const MARCA_MACROS = Buffer.from('vbaProject.bin');

/** Claves de rango de una hoja; el índice de `WorkSheet` las tipa como `any`. */
interface RangosHoja {
  '!ref'?: string;
  '!fullref'?: string;
}

@Injectable()
export class SheetJsLectorHojasAdapter implements LectorHojasPort {
  /** SheetJS es síncrono; `then` convierte sus rechazos en una promesa, como exige el puerto. */
  leer(archivo: ArchivoImportado): Promise<HojaLeida> {
    return Promise.resolve().then(() => {
      const extension = this.extensionDe(archivo.nombre);
      return extension === 'xlsx' ? this.leerXlsx(archivo) : this.leerCsv(archivo);
    });
  }

  escribir(hojas: readonly HojaPlantilla[], formato: FormatoPlantilla): Promise<Buffer> {
    return Promise.resolve().then(() => this.escribirAhora(hojas, formato));
  }

  private escribirAhora(hojas: readonly HojaPlantilla[], formato: FormatoPlantilla): Buffer {
    const libro = XLSX.utils.book_new();
    for (const hoja of hojas) {
      XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(hoja.filas), hoja.nombre);
    }

    if (formato === 'csv') {
      // D11: el CSV lleva solo la hoja principal; la de instrucciones es exclusiva del .xlsx.
      const principal = XLSX.utils.sheet_to_csv(libro.Sheets[libro.SheetNames[0]]);
      return Buffer.from(principal, 'utf8');
    }
    const salida: unknown = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
    return Buffer.isBuffer(salida) ? salida : Buffer.from(salida as Uint8Array);
  }

  private extensionDe(nombre: string): FormatoPlantilla {
    const extension = nombre.toLowerCase().split('.').pop() ?? '';
    if (extension === 'xlsx' || extension === 'csv') {
      return extension;
    }
    throw archivoInvalido('El archivo debe ser .xlsx o .csv');
  }

  private leerXlsx(archivo: ArchivoImportado): HojaLeida {
    const contenido = archivo.contenido;
    if (contenido.length < 4 || !contenido.subarray(0, 4).equals(FIRMA_ZIP)) {
      throw archivoInvalido('El archivo .xlsx no es un libro de Excel válido');
    }
    if (contenido.includes(MARCA_MACROS)) {
      throw archivoInvalido('El archivo contiene macros; guárdelo como .xlsx sin macros');
    }

    const libro = XLSX.read(contenido, { ...OPCIONES_LECTURA, type: 'buffer' });
    const hoja = this.primeraHoja(libro);
    const rangos = hoja as unknown as RangosHoja;
    const referencia = rangos['!ref'];
    if (!referencia) {
      throw archivoInvalido('La hoja del libro no tiene datos');
    }
    const rango = XLSX.utils.decode_range(referencia);
    // `!fullref` guarda el rango sin recortar cuando `sheetRows` cortó la lectura.
    const rangoCompleto = XLSX.utils.decode_range(rangos['!fullref'] ?? referencia);

    return {
      ...this.matrizDe(hoja, rango.s.r + 2),
      filasDeDatos: Math.max(0, rangoCompleto.e.r - rango.s.r),
    };
  }

  private leerCsv(archivo: ArchivoImportado): HojaLeida {
    let texto: string;
    try {
      texto = new TextDecoder('utf-8', { fatal: true }).decode(archivo.contenido);
    } catch {
      throw archivoInvalido('El archivo .csv no está codificado en UTF-8');
    }
    if (texto.includes('\u0000')) {
      throw archivoInvalido('El archivo .csv no es un texto válido');
    }

    const libro = XLSX.read(texto, { ...OPCIONES_LECTURA, type: 'string' });
    const hoja = this.primeraHoja(libro);
    return {
      ...this.matrizDe(hoja, 2),
      filasDeDatos: Math.max(0, contarRegistrosCsv(texto) - 1),
    };
  }

  private primeraHoja(libro: XLSX.WorkBook): XLSX.WorkSheet {
    const nombre = libro.SheetNames[0];
    const hoja = nombre ? libro.Sheets[nombre] : undefined;
    if (!hoja) {
      throw archivoInvalido('El libro de Excel no tiene hojas con datos');
    }
    return hoja;
  }

  private matrizDe(
    hoja: XLSX.WorkSheet,
    filaInicialDatos: number,
  ): { encabezados: unknown[]; filas: unknown[][]; filaInicialDatos: number } {
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, {
      header: 1,
      raw: true,
      defval: '',
    });
    return {
      encabezados: matriz[0] ?? [],
      filas: matriz.slice(1),
      filaInicialDatos,
    };
  }
}

/**
 * El tope de 5 000 filas se cuenta sobre el CSV completo: `sheetRows` recorta la lectura, pero un
 * archivo con más filas debe rechazarse antes de validar. Los saltos dentro de comillas no cuentan.
 */
function contarRegistrosCsv(texto: string): number {
  let registros = 0;
  let enComillas = false;
  let hayContenido = false;

  for (const caracter of texto) {
    if (caracter === '"') {
      enComillas = !enComillas;
      hayContenido = true;
      continue;
    }
    if (!enComillas && (caracter === '\n' || caracter === '\r')) {
      if (hayContenido) registros += 1;
      hayContenido = false;
      continue;
    }
    if (caracter !== ' ') {
      hayContenido = true;
    }
  }
  if (hayContenido) registros += 1;
  return registros;
}
