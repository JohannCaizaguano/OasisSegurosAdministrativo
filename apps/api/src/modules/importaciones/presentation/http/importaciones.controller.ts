import type {
  ImportacionResumen,
  ListarImportacionesQuery,
  ResultadoValidacionCarga,
  ResumenImportacion,
  RespuestaPaginada,
  TipoImportacion,
  ValidarCargaInput,
  VistaPreviaImportacion,
} from '@oasis/shared';
import {
  idUuidParamSchema,
  listarImportacionesQuerySchema,
  TIPOS_IMPORTACION,
  tipoImportacionSchema,
  validarCargaSchema,
} from '@oasis/shared';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import {
  ZodBody,
  ZodParam,
  ZodParamCampo,
  ZodQuery,
} from '../../../../common/pipes/zod-validation.pipe';
import { ValidacionError } from '../../../../shared-kernel/domain-error';
import { ConfirmarImportacionUseCase } from '../../application/use-cases/confirmar-importacion.use-case';
import { ExportarErroresImportacionUseCase } from '../../application/use-cases/exportar-errores-importacion.use-case';
import { GenerarPlantillaUseCase } from '../../application/use-cases/generar-plantilla.use-case';
import { ListarImportacionesUseCase } from '../../application/use-cases/listar-importaciones.use-case';
import { ValidarCargaUseCase } from '../../application/use-cases/validar-carga.use-case';
import { VistaPreviaImportacionUseCase } from '../../application/use-cases/vista-previa-importacion.use-case';
import { MAX_BYTES_ARCHIVO } from '../../domain/limites';
import type { FormatoPlantilla } from '../../domain/plantilla';

const vistaPreviaBodySchema = z.object({
  tipo: tipoImportacionSchema,
  aseguradoraId: z.preprocess(
    (valor) => (valor === '' || valor === null ? undefined : valor),
    z.uuid().optional(),
  ),
});
const vistaPreviaIdParamSchema = z.object({ vistaPreviaId: z.uuid() });
const confirmarBodySchema = z.object({
  confirmado: z.literal(true, { error: 'Debe confirmar la importación para continuar' }),
  resoluciones: z.record(z.string(), z.uuid()).optional(),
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

/** Nombre del CSV de errores derivado del archivo importado, sin caracteres inseguros. */
function nombreCsvErrores(nombreArchivo: string): string {
  const base = nombreArchivo
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 80);
  return `errores-${base || 'importacion'}.csv`;
}

@ApiTags('importaciones')
@Controller('importaciones')
@Roles('ADMIN', 'OPERADOR')
export class ImportacionesController {
  constructor(
    private readonly vistaPrevia: VistaPreviaImportacionUseCase,
    private readonly confirmar: ConfirmarImportacionUseCase,
    private readonly validarCarga: ValidarCargaUseCase,
    private readonly generarPlantilla: GenerarPlantillaUseCase,
    private readonly listarImportaciones: ListarImportacionesUseCase,
    private readonly exportarErrores: ExportarErroresImportacionUseCase,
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
        aseguradoraId: { type: 'string', format: 'uuid' },
      },
    },
  })
  @ApiOperation({ summary: 'Valida un archivo y devuelve la vista previa de la importación' })
  async previsualizar(
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @ZodBody(vistaPreviaBodySchema) cuerpo: { tipo: TipoImportacion; aseguradoraId?: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<VistaPreviaImportacion> {
    if (!archivo) {
      throw new ValidacionError('Debe adjuntar el archivo', [
        { path: ['archivo'], message: 'Debe adjuntar un archivo .xlsx o .csv' },
      ]);
    }
    return this.vistaPrevia.ejecutar({
      tipo: cuerpo.tipo,
      aseguradoraId: cuerpo.aseguradoraId,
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
    @ZodBody(confirmarBodySchema)
    cuerpo: { confirmado: true; resoluciones?: Record<string, string> },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ResumenImportacion> {
    return this.confirmar.ejecutar(params.vistaPreviaId, usuario.id, {
      resoluciones: cuerpo.resoluciones,
    });
  }

  @Post(':id/validar-pagos')
  @Auditar('VALIDAR_CARGA', 'Importacion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Valida todos los pagos REGISTRADO de una carga de aseguradora (HU-50)',
  })
  async validarPagos(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(validarCargaSchema) _cuerpo: ValidarCargaInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Req() req: Request & { id?: string | number },
  ): Promise<ResultadoValidacionCarga> {
    return this.validarCarga.ejecutar({
      importacionId: params.id,
      usuarioId: usuario.id,
      ip: req.ip ?? null,
      requestId: req.id ? String(req.id) : null,
    });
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

  @Get()
  @ApiOperation({ summary: 'Historial de importaciones con sus totales (HU-80)' })
  async listar(
    @ZodQuery(listarImportacionesQuerySchema) query: ListarImportacionesQuery,
  ): Promise<RespuestaPaginada<ImportacionResumen>> {
    const pagina = await this.listarImportaciones.ejecutar({
      tipo: query.tipo,
      pagina: query.page,
      porPagina: query.pageSize,
    });
    return {
      data: pagina.items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Get(':id/errores.csv')
  @ApiOperation({ summary: 'Descarga en CSV las filas fallidas de una importación (HU-80)' })
  async errores(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<StreamableFile> {
    const { nombreArchivo, errores } = await this.exportarErrores.ejecutar(params.id);
    const contenido = generarCsvSeguro(
      ['Fila', 'Columna', 'Mensaje'],
      errores.map((error) => [error.fila, error.columna, error.mensaje]),
    );
    return new StreamableFile(Buffer.from(contenido, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${nombreCsvErrores(nombreArchivo)}"`,
    });
  }
}
