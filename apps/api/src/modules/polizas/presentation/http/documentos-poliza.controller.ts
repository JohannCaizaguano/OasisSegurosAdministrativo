import { idUuidParamSchema, MAX_TAMANO_ARCHIVO_BYTES, type DocumentoPoliza } from '@oasis/shared';
import {
  Controller,
  Get,
  HttpCode,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodParam } from '../../../../common/pipes/zod-validation.pipe';
import { ValidacionError } from '../../../../shared-kernel/domain-error';
import {
  AdjuntarDocumentoPolizaUseCase,
  DesactivarDocumentoPolizaUseCase,
  DescargarDocumentoPolizaUseCase,
  ListarDocumentosPolizaUseCase,
} from '../../application/use-cases/documentos-poliza.use-cases';

const documentoParamsSchema = z.object({
  id: z.uuid(),
  docId: z.uuid(),
});

interface ArchivoSubido {
  originalname: string;
  buffer: Buffer;
}

function nombreSeguroArchivo(original: string): string {
  const base = original.split(/[\\/]/).pop()?.trim() ?? '';
  const limpio = base.replace(/[\r\n"]/g, '_').slice(0, 200);
  return limpio || 'documento';
}

function aStreamableFile(documento: {
  nombreOriginal: string;
  tipoMime: string;
  contenido: Buffer;
}): StreamableFile {
  const nombre = nombreSeguroArchivo(documento.nombreOriginal);
  return new StreamableFile(documento.contenido, {
    type: documento.tipoMime,
    disposition: `attachment; filename="${nombre}"`,
    length: documento.contenido.length,
  });
}

@ApiTags('polizas')
@Controller('polizas/:id/documentos')
@Roles('ADMIN', 'OPERADOR')
export class DocumentosPolizaController {
  constructor(
    private readonly adjuntarDocumento: AdjuntarDocumentoPolizaUseCase,
    private readonly listarDocumentos: ListarDocumentosPolizaUseCase,
    private readonly descargarDocumento: DescargarDocumentoPolizaUseCase,
    private readonly desactivarDocumento: DesactivarDocumentoPolizaUseCase,
  ) {}

  @Post()
  @Auditar('CREAR', 'Poliza')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_TAMANO_ARCHIVO_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo'],
      properties: { archivo: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Adjunta un documento (PDF/JPG/PNG máx. 5 MB) a la póliza' })
  async adjuntar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<DocumentoPoliza> {
    if (!archivo) {
      throw new ValidacionError('Debe adjuntar un archivo', {
        campo: 'archivo',
        motivo: 'ARCHIVO_REQUERIDO',
      });
    }
    return this.adjuntarDocumento.ejecutar({
      polizaId: params.id,
      usuarioId: usuario.id,
      nombreOriginal: nombreSeguroArchivo(archivo.originalname),
      contenido: archivo.buffer,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Lista los documentos activos de una póliza' })
  listar(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<DocumentoPoliza[]> {
    return this.listarDocumentos.ejecutar(params.id);
  }

  @Get(':docId')
  @ApiOperation({ summary: 'Descarga un documento activo de la póliza' })
  async descargar(
    @ZodParam(documentoParamsSchema) params: { id: string; docId: string },
  ): Promise<StreamableFile> {
    const doc = await this.descargarDocumento.ejecutar(params.id, params.docId);
    return aStreamableFile(doc);
  }

  @Post(':docId/desactivar')
  @Auditar('DESACTIVAR', 'Poliza')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva un documento de la póliza sin eliminarlo (RN-09)' })
  desactivar(
    @ZodParam(documentoParamsSchema) params: { id: string; docId: string },
  ): Promise<DocumentoPoliza> {
    return this.desactivarDocumento.ejecutar(params.id, params.docId);
  }
}

@ApiTags('polizas')
@Controller('mis-polizas/:id/documentos')
@Roles('CLIENTE')
export class MisDocumentosPolizaController {
  constructor(
    private readonly listarDocumentos: ListarDocumentosPolizaUseCase,
    private readonly descargarDocumento: DescargarDocumentoPolizaUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista los documentos activos de una póliza propia (RN-07)' })
  listar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<DocumentoPoliza[]> {
    return this.listarDocumentos.ejecutar(params.id, { clienteId: usuario.clienteId });
  }

  @Get(':docId')
  @ApiOperation({ summary: 'Descarga un documento activo de una póliza propia (RN-07)' })
  async descargar(
    @ZodParam(documentoParamsSchema) params: { id: string; docId: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const doc = await this.descargarDocumento.ejecutar(params.id, params.docId, {
      clienteId: usuario.clienteId,
    });
    return aStreamableFile(doc);
  }
}
