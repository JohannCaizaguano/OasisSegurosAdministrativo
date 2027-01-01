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
    ['El número de póliza se asigna automáticamente con formato POL-AAAA-NNNNN.'],
  ],
  PAGOS_ASEGURADORA: [
    ['Instrucciones — pagos notificados por la aseguradora'],
    ['No cambie los encabezados de la hoja: son los que el sistema reconoce.'],
    ['Escriba una fila por pago a partir de la fila 2; la fila 1 es la cabecera.'],
    ['Seleccione primero la aseguradora en pantalla antes de subir el archivo.'],
    ['identificacionCliente y ramo identifican la póliza vigente de esa aseguradora (RN-23).'],
    [
      'Si un cliente tiene varias pólizas vigentes en el mismo ramo, podrá elegir cuál corresponde en la vista previa.',
    ],
    ['fechaCobro: dd/mm/aaaa, aaaa-mm-dd o número de serie de Excel.'],
    [
      'monto: 1234.50 o 1.234,50; la suma acumulada por póliza no puede superar su saldo pendiente (RN-02).',
    ],
    ['referencia: obligatoria y única por póliza (RN-22).'],
    [
      'Los pagos se registran con el método Débito bancario en estado REGISTRADO para su validación posterior.',
    ],
  ],
};

const NOMBRES_HOJA: Record<TipoImportacion, string> = {
  CLIENTES: 'Clientes',
  POLIZAS: 'Polizas',
  PAGOS_ASEGURADORA: 'PagosAseguradora',
};

const SLUGS_PLANTILLA: Record<TipoImportacion, string> = {
  CLIENTES: 'clientes',
  POLIZAS: 'polizas',
  PAGOS_ASEGURADORA: 'pagos-aseguradora',
};

/** D11: encabezados, una fila de ejemplo y, en .xlsx, la hoja «Instrucciones». */
export function plantillaDe(tipo: TipoImportacion, formato: FormatoPlantilla): Plantilla {
  const columnas = columnasDe(tipo);
  const principal: HojaPlantilla = {
    nombre: NOMBRES_HOJA[tipo],
    filas: [
      columnas.map((columna) => columna.encabezado),
      columnas.map((columna) => columna.ejemplo),
    ],
  };
  return {
    nombre: `plantilla-${SLUGS_PLANTILLA[tipo]}.${formato}`,
    tipoMime: formato === 'xlsx' ? TIPO_MIME_XLSX : TIPO_MIME_CSV,
    hojas:
      formato === 'xlsx'
        ? [principal, { nombre: 'Instrucciones', filas: INSTRUCCIONES[tipo] }]
        : [principal],
  };
}
