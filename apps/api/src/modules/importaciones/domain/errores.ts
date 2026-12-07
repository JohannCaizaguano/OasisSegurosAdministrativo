import type { ErrorImportacion } from '@oasis/shared';

import { ReglaNegocioError } from '../../../shared-kernel/domain-error';
import { MAX_FILAS_IMPORTACION } from './limites';

export function archivoInvalido(mensaje: string): ReglaNegocioError {
  return new ReglaNegocioError(mensaje, { motivo: 'ARCHIVO_INVALIDO' });
}

export function demasiadasFilas(): ReglaNegocioError {
  return new ReglaNegocioError(`El archivo no puede superar las ${MAX_FILAS_IMPORTACION} filas`, {
    motivo: 'DEMASIADAS_FILAS',
    maximo: MAX_FILAS_IMPORTACION,
  });
}

export function encabezadosInvalidos(faltantes: readonly string[]): ReglaNegocioError {
  return new ReglaNegocioError(`Faltan columnas obligatorias: ${faltantes.join(', ')}`, {
    motivo: 'ENCABEZADOS_INVALIDOS',
    columnas: faltantes,
  });
}

export function columnasProhibidas(columnas: readonly string[]): ReglaNegocioError {
  return new ReglaNegocioError(
    `El número de póliza se genera automáticamente; retire la columna: ${columnas.join(', ')}`,
    {
      motivo: 'ENCABEZADOS_INVALIDOS',
      columnas,
    },
  );
}

export function errorDeFila(fila: number, columna: string, mensaje: string): ErrorImportacion {
  return { fila, columna, mensaje };
}

export function yaExisteCliente(fila: number): ErrorImportacion {
  return errorDeFila(fila, 'identificacion', 'Ya existe un cliente con esta identificación');
}
