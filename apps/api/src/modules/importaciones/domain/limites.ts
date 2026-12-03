/** HU-34 (D9): el archivo se procesa en memoria y no puede superar 5 MB. */
export const MAX_BYTES_ARCHIVO = 5 * 1024 * 1024;

/** HU-34 (D9): más de 5 000 filas de datos responden 422 `DEMASIADAS_FILAS`. */
export const MAX_FILAS_IMPORTACION = 5000;

/** D9: la vista previa vive 30 minutos en Redis. */
export const TTL_VISTA_PREVIA_SEGUNDOS = 30 * 60;
