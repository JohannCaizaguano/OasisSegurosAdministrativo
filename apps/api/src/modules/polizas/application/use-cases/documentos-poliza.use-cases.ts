import type { DocumentoPoliza, TipoMimeDocumentoPoliza } from '@oasis/shared';

import type { AlmacenArchivosPort } from '../../../../shared-kernel/almacen-archivos.port';
import { NoEncontradoError, ProhibidoError } from '../../../../shared-kernel/domain-error';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';

export interface ComandoAdjuntarDocumento {
  polizaId: string;
  usuarioId: string;
  nombreOriginal: string;
  contenido: Buffer;
}

export interface DocumentoDescargado {
  nombreOriginal: string;
  tipoMime: TipoMimeDocumentoPoliza;
  contenido: Buffer;
}

/** Opciones de propiedad: cuando `clienteId` está definido (aunque sea `null`), exige RN-07. */
export interface OpcionesPropietarioDocumento {
  clienteId?: string | null;
}

async function exigirPolizaAccesible(
  polizas: PolizasRepositoryPort,
  polizaId: string,
  opciones?: OpcionesPropietarioDocumento,
): Promise<void> {
  if (opciones && 'clienteId' in opciones) {
    if (!opciones.clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    const poliza = await polizas.buscarPorId(polizaId, { clienteId: opciones.clienteId });
    if (!poliza) {
      throw new NoEncontradoError('Póliza', polizaId);
    }
    return;
  }
  const poliza = await polizas.buscarPorId(polizaId);
  if (!poliza) {
    throw new NoEncontradoError('Póliza', polizaId);
  }
}

export class AdjuntarDocumentoPolizaUseCase {
  constructor(
    private readonly polizas: PolizasRepositoryPort,
    private readonly almacen: AlmacenArchivosPort,
  ) {}

  async ejecutar(comando: ComandoAdjuntarDocumento): Promise<DocumentoPoliza> {
    await exigirPolizaAccesible(this.polizas, comando.polizaId);
    const guardado = await this.almacen.guardar(comando.contenido, 'polizas');
    try {
      return await this.polizas.crearDocumento({
        polizaId: comando.polizaId,
        nombreOriginal: comando.nombreOriginal,
        tipoMime: guardado.tipoMime,
        tamanoBytes: guardado.tamanoBytes,
        rutaAlmacen: guardado.rutaAlmacen,
        creadoPorId: comando.usuarioId,
      });
    } catch (error) {
      await this.almacen.eliminar(guardado.rutaAlmacen);
      throw error;
    }
  }
}

export class ListarDocumentosPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(
    polizaId: string,
    opciones?: OpcionesPropietarioDocumento,
  ): Promise<DocumentoPoliza[]> {
    await exigirPolizaAccesible(this.polizas, polizaId, opciones);
    return this.polizas.listarDocumentosActivos(polizaId);
  }
}

export class DescargarDocumentoPolizaUseCase {
  constructor(
    private readonly polizas: PolizasRepositoryPort,
    private readonly almacen: AlmacenArchivosPort,
  ) {}

  async ejecutar(
    polizaId: string,
    docId: string,
    opciones?: OpcionesPropietarioDocumento,
  ): Promise<DocumentoDescargado> {
    await exigirPolizaAccesible(this.polizas, polizaId, opciones);
    const documento = await this.polizas.buscarDocumentoActivo(polizaId, docId);
    if (!documento) {
      throw new NoEncontradoError('Documento', docId);
    }
    const contenido = await this.almacen.leer(documento.rutaAlmacen);
    return {
      nombreOriginal: documento.nombreOriginal,
      tipoMime: documento.tipoMime,
      contenido,
    };
  }
}

export class DesactivarDocumentoPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(polizaId: string, docId: string): Promise<DocumentoPoliza> {
    const desactivado = await this.polizas.desactivarDocumento(polizaId, docId);
    if (!desactivado) {
      throw new NoEncontradoError('Documento', docId);
    }
    return desactivado;
  }
}
