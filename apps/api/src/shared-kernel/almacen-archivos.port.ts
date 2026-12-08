import type { TipoMimeDocumentoPoliza } from '@oasis/shared';

export const ALMACEN_ARCHIVOS_PORT = Symbol('AlmacenArchivosPort');

export interface ArchivoGuardado {
  rutaAlmacen: string;
  tipoMime: TipoMimeDocumentoPoliza;
  tamanoBytes: number;
}

export interface AlmacenArchivosPort {
  guardar(contenido: Buffer, subdirectorio?: string): Promise<ArchivoGuardado>;
  leer(rutaAlmacen: string): Promise<Buffer>;
  eliminar(rutaAlmacen: string): Promise<void>;
}
