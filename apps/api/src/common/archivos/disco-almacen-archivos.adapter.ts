import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, posix, resolve, sep } from 'node:path';
import { MAX_TAMANO_ARCHIVO_BYTES, type TipoMimeDocumentoPoliza } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { AppConfig } from '../../config/app.config';
import {
  ArchivoDemasiadoGrandeError,
  NoEncontradoError,
  ValidacionError,
} from '../../shared-kernel/domain-error';
import type { AlmacenArchivosPort, ArchivoGuardado } from './almacen-archivos.port';

interface FirmaArchivo {
  tipoMime: TipoMimeDocumentoPoliza;
  extension: string;
  coincide: (buf: Buffer) => boolean;
}

const FIRMAS: readonly FirmaArchivo[] = [
  {
    tipoMime: 'application/pdf',
    extension: 'pdf',
    // %PDF-
    coincide: (buf) =>
      buf.length >= 5 &&
      buf[0] === 0x25 &&
      buf[1] === 0x50 &&
      buf[2] === 0x44 &&
      buf[3] === 0x46 &&
      buf[4] === 0x2d,
  },
  {
    tipoMime: 'image/jpeg',
    extension: 'jpg',
    // FF D8 FF
    coincide: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    tipoMime: 'image/png',
    extension: 'png',
    // 89 50 4E 47
    coincide: (buf) =>
      buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
  },
];

function detectarFirma(contenido: Buffer): FirmaArchivo | null {
  return FIRMAS.find((firma) => firma.coincide(contenido)) ?? null;
}

function esErrorNoExiste(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ENOENT'
  );
}

@Injectable()
export class DiscoAlmacenArchivosAdapter implements AlmacenArchivosPort {
  private readonly raiz: string;

  constructor(config: AppConfig) {
    this.raiz = resolve(config.archivosDir);
  }

  async guardar(contenido: Buffer, subdirectorio?: string): Promise<ArchivoGuardado> {
    if (contenido.length === 0) {
      throw new ValidacionError('El archivo está vacío', {
        campo: 'archivo',
        motivo: 'ARCHIVO_VACIO',
      });
    }
    if (contenido.length > MAX_TAMANO_ARCHIVO_BYTES) {
      throw new ArchivoDemasiadoGrandeError();
    }
    const firma = detectarFirma(contenido);
    if (!firma) {
      throw new ValidacionError('Solo se admiten archivos PDF, JPG o PNG válidos', {
        campo: 'archivo',
        motivo: 'TIPO_ARCHIVO_INVALIDO',
      });
    }

    const nombreArchivo = `${randomUUID()}.${firma.extension}`;
    const rutaRelativa = subdirectorio
      ? posix.join(this.validarSubdirectorio(subdirectorio), nombreArchivo)
      : nombreArchivo;
    const rutaAbsoluta = this.resolverRutaSegura(rutaRelativa);

    await mkdir(dirname(rutaAbsoluta), { recursive: true });
    await writeFile(rutaAbsoluta, contenido);

    return {
      rutaAlmacen: rutaRelativa,
      tipoMime: firma.tipoMime,
      tamanoBytes: contenido.length,
    };
  }

  async leer(rutaAlmacen: string): Promise<Buffer> {
    const rutaAbsoluta = this.resolverRutaSegura(rutaAlmacen);
    try {
      return await readFile(rutaAbsoluta);
    } catch (error) {
      if (esErrorNoExiste(error)) {
        throw new NoEncontradoError('Archivo');
      }
      throw error;
    }
  }

  async eliminar(rutaAlmacen: string): Promise<void> {
    const rutaAbsoluta = this.resolverRutaSegura(rutaAlmacen);
    try {
      await unlink(rutaAbsoluta);
    } catch (error) {
      if (!esErrorNoExiste(error)) {
        throw error;
      }
    }
  }

  private validarSubdirectorio(subdirectorio: string): string {
    const limpio = subdirectorio.trim();
    if (!/^[a-zA-Z0-9_-]+(\/[a-zA-Z0-9_-]+)*$/.test(limpio)) {
      throw new ValidacionError('Ruta de almacenamiento inválida', {
        campo: 'archivo',
        motivo: 'RUTA_INVALIDA',
      });
    }
    return limpio;
  }

  private resolverRutaSegura(rutaRelativa: string): string {
    if (!rutaRelativa || rutaRelativa.startsWith('/') || rutaRelativa.includes('\\')) {
      throw new ValidacionError('Ruta de almacenamiento inválida', {
        campo: 'archivo',
        motivo: 'RUTA_INVALIDA',
      });
    }
    const destino = resolve(this.raiz, rutaRelativa);
    const prefijo = this.raiz.endsWith(sep) ? this.raiz : `${this.raiz}${sep}`;
    if (!destino.startsWith(prefijo)) {
      throw new ValidacionError('Ruta de almacenamiento inválida', {
        campo: 'archivo',
        motivo: 'RUTA_INVALIDA',
      });
    }
    return destino;
  }
}
