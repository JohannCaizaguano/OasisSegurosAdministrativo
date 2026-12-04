import type { ResumenImportacion, TipoImportacion, VistaPreviaImportacion } from '@oasis/shared';
import { TIPOS_IMPORTACION, tipoImportacionSchema } from '@oasis/shared';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
import {
  ZodBody,
  ZodParam,
  ZodParamCampo,
  ZodQuery,
} from '../../../../common/pipes/zod-validation.pipe';
import { ValidacionError } from '../../../../shared-kernel/domain-error';
import { ConfirmarImportacionUseCase } from '../../application/use-cases/confirmar-importacion.use-case';
import { GenerarPlantillaUseCase } from '../../application/use-cases/generar-plantilla.use-case';
import { VistaPreviaImportacionUseCase } from '../../application/use-cases/vista-previa-importacion.use-case';
import { MAX_BYTES_ARCHIVO } from '../../domain/limites';
import type { FormatoPlantilla } from '../../domain/plantilla';

const vistaPreviaBodySchema = z.object({ tipo: tipoImportacionSchema });
const vistaPreviaIdParamSchema = z.object({ vistaPreviaId: z.uuid() });
const confirmarBodySchema = z.object({
  confirmado: z.literal(true, { error: 'Debe confirmar la importación para continuar' }),
});

/** Lo mínimo que se usa del archivo que multer deja en memoria. */
interface ArchivoSubido {
  originalname: string;
  buffer: Buffer;
}

/** El archivo nunca toca el disco: solo se conserva el nombre para el resumen. */
function nombreDeArchivo(original: string): string {
  const nombre = original.split(/[\\/]/).pop()?.trim() ?? '';
  return nombre.slice(0, 200) || 'archivo';
}

@ApiTags('importaciones')
@Controller('importaciones')
@Roles('ADMIN', 'OPERADOR')
export class ImportacionesController {
  constructor(
    private readonly vistaPrevia: VistaPreviaImportacionUseCase,
    private readonly confirmar: ConfirmarImportacionUseCase,
    private readonly generarPlantilla: GenerarPlantillaUseCase,
  ) {}

  @Post('vista-previa')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_BYTES_ARCHIVO } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo', 'tipo'],
      properties: {
        archivo: { type: 'string', format: 'binary' },
        tipo: { type: 'string', enum: [...TIPOS_IMPORTACION] },
      },
    },
  })
  @ApiOperation({ summary: 'Valida un archivo y devuelve la vista previa de la importación' })
  async previsualizar(
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @ZodBody(vistaPreviaBodySchema) cuerpo: { tipo: TipoImportacion },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<VistaPreviaImportacion> {
    if (!archivo) {
      throw new ValidacionError('Debe adjuntar el archivo', [
        { path: ['archivo'], message: 'Debe adjuntar un archivo .xlsx o .csv' },
      ]);
    }
    return this.vistaPrevia.ejecutar({
      tipo: cuerpo.tipo,
      usuarioId: usuario.id,
      archivo: { nombre: nombreDeArchivo(archivo.originalname), contenido: archivo.buffer },
    });
  }

  @Post(':vistaPreviaId/confirmar')
  @Auditar('IMPORTAR', 'Importacion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirma una vista previa e importa sus filas válidas' })
  async confirmarImportacion(
    @ZodParam(vistaPreviaIdParamSchema) params: { vistaPreviaId: string },
    @ZodBody(confirmarBodySchema) _cuerpo: { confirmado: true },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ResumenImportacion> {
    return this.confirmar.ejecutar(params.vistaPreviaId, usuario.id);
  }

  @Get('plantillas/:tipo')
  @ApiOperation({ summary: 'Descarga la plantilla de importación en .xlsx o .csv' })
  async plantilla(
    @ZodParamCampo('tipo', tipoImportacionSchema) tipo: TipoImportacion,
    @ZodQuery(z.object({ formato: z.enum(['xlsx', 'csv']).default('xlsx') }))
    query: { formato: FormatoPlantilla },
  ): Promise<StreamableFile> {
    const generada = await this.generarPlantilla.ejecutar(tipo, query.formato);
    // Sin `StreamableFile`, Nest serializa el Buffer como JSON.
    return new StreamableFile(generada.contenido, {
      type: generada.tipoMime,
      disposition: `attachment; filename="${generada.nombre}"`,
      length: generada.contenido.length,
    });
  }
}
