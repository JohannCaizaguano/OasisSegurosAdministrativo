import type { TipoImportacion } from '@oasis/shared';

import { columnasDe } from './columnas';

export type FormatoPlantilla = 'xlsx' | 'csv';

/** Una hoja de la plantilla: nombre y matriz de celdas (encabezados y filas). */
export interface HojaPlantilla {
  nombre: string;
  filas: string[][];
}

export interface Plantilla {
  nombre: string;
  tipoMime: string;
  hojas: HojaPlantilla[];
}

const TIPO_MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TIPO_MIME_CSV = 'text/csv; charset=utf-8';

const INSTRUCCIONES: Record<TipoImportacion, string[][]> = {
  CLIENTES: [
    ['Instrucciones — importación de clientes'],
    ['No cambie los encabezados de la hoja: son los que el sistema reconoce.'],
    ['Escriba una fila por cliente a partir de la fila 2; la fila 1 es la cabecera.'],
    ['tipoIdentificacion: CEDULA, RUC o PASAPORTE.'],
    ['Fechas: dd/mm/aaaa, aaaa-mm-dd o número de serie de Excel.'],
    ['Máximo 5 MB y 5 000 filas por archivo.'],
    ['Una identificación que ya existe no se actualiza: se informa como error de fila.'],
    ['Las filas con errores no se importan; corríjalas y vuelva a cargar el archivo.'],
  ],
  POLIZAS: [
    ['Instrucciones — importación de pólizas'],
    ['No cambie los encabezados de la hoja: son los que el sistema reconoce.'],
    ['Escriba una fila por póliza a partir de la fila 2; la fila 1 es la cabecera.'],
    ['identificacionCliente debe existir en el sistema: importe primero el archivo de clientes.'],
    ['rucAseguradora: RUC de una aseguradora activa.'],
    ['ramo: código o nombre de un ramo activo (por ejemplo VIDA).'],
    ['Fechas: dd/mm/aaaa, aaaa-mm-dd o número de serie de Excel.'],
    ['Montos: 1234.50 o 1.234,50.'],
    ['numeroCuotas: opcional; si se omite, la póliza se crea con una sola cuota.'],
    ['Máximo 5 MB y 5 000 filas por archivo.'],
    ['Un número de póliza que ya existe no se actualiza: se informa como error de fila.'],
  ],
};

/** D11: encabezados, una fila de ejemplo y, en .xlsx, la hoja «Instrucciones». */
export function plantillaDe(tipo: TipoImportacion, formato: FormatoPlantilla): Plantilla {
  const columnas = columnasDe(tipo);
  const principal: HojaPlantilla = {
    nombre: tipo === 'CLIENTES' ? 'Clientes' : 'Polizas',
    filas: [
      columnas.map((columna) => columna.encabezado),
      columnas.map((columna) => columna.ejemplo),
    ],
  };
  return {
    nombre: `plantilla-${tipo === 'CLIENTES' ? 'clientes' : 'polizas'}.${formato}`,
    tipoMime: formato === 'xlsx' ? TIPO_MIME_XLSX : TIPO_MIME_CSV,
    hojas:
      formato === 'xlsx'
        ? [principal, { nombre: 'Instrucciones', filas: INSTRUCCIONES[tipo] }]
        : [principal],
  };
}
