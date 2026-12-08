import type {
  CrearSolicitudTitularInput,
  ListarSolicitudesTitularQuery,
  ListarSolicitudesTitularRespuesta,
  ResolverSolicitudTitularInput,
  SolicitudTitular as SolicitudTitularRespuesta,
} from '@oasis/shared';
import {
  crearSolicitudTitularSchema,
  idUuidParamSchema,
  listarSolicitudesTitularQuerySchema,
  resolverSolicitudTitularSchema,
} from '@oasis/shared';
import { Controller, Get, HttpCode, Inject, Post, Req, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { ExportarDatosTitularUseCase } from '../../application/use-cases/exportar-datos-titular.use-case';
import { ListarSolicitudesUseCase } from '../../application/use-cases/listar-solicitudes.use-case';
import { RegistrarSolicitudUseCase } from '../../application/use-cases/registrar-solicitud.use-case';
import { ResolverSolicitudUseCase } from '../../application/use-cases/resolver-solicitud.use-case';
import type { SolicitudTitular } from '../../domain/solicitud-titular';
import { aRespuestaSolicitud } from './solicitud-titular.respuesta';

/** HU-53 (D12 y D13): solicitudes de acceso, rectificación y eliminación del titular. */
@ApiTags('solicitudes-titular')
@Controller('solicitudes-titular')
@Roles('ADMIN', 'OPERADOR')
export class SolicitudesTitularController {
  constructor(
    private readonly registrarSolicitud: RegistrarSolicitudUseCase,
    private readonly listarSolicitudes: ListarSolicitudesUseCase,
    private readonly resolverSolicitud: ResolverSolicitudUseCase,
    private readonly exportarDatos: ExportarDatosTitularUseCase,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
  ) {}

  @Post()
  @Auditar('CREAR', 'SolicitudTitular')
  @ApiOperation({ summary: 'Registra la solicitud del titular con su vencimiento a 10 días' })
  async crear(
    @ZodBody(crearSolicitudTitularSchema) datos: CrearSolicitudTitularInput,
  ): Promise<SolicitudTitularRespuesta> {
    return this.aRespuesta(await this.registrarSolicitud.ejecutar(datos));
  }

  @Get()
  @ApiOperation({
    summary: 'Lista las solicitudes por vencimiento e indica las que están por vencer (HU-81)',
  })
  async listar(
    @ZodQuery(listarSolicitudesTitularQuerySchema) query: ListarSolicitudesTitularQuery,
  ): Promise<ListarSolicitudesTitularRespuesta> {
    const pagina = await this.listarSolicitudes.ejecutar({
      tipo: query.tipo,
      estado: query.estado,
      q: query.q,
      pagina: query.page,
      porPagina: query.pageSize,
    });
    return {
      data: pagina.items.map((solicitud) => this.aRespuesta(solicitud)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Get(':id/exportacion')
  @ApiProduces('application/json')
  @ApiOperation({
    summary: 'Descarga los datos del titular de una solicitud de acceso resuelta (D13)',
  })
  async exportacion(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<StreamableFile> {
    const { nombreArchivo, contenido } = await this.exportarDatos.ejecutar(params.id);
    // Sin `StreamableFile`, Nest serializaría el Buffer como JSON y perdería la cabecera.
    return new StreamableFile(Buffer.from(JSON.stringify(contenido, null, 2), 'utf8'), {
      type: 'application/json; charset=utf-8',
      disposition: `attachment; filename="${nombreArchivo}"`,
    });
  }

  @Post(':id/resolver')
  @Auditar('RESOLVER', 'SolicitudTitular')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Resuelve la solicitud con una nota; la eliminación solo la resuelve el ADMIN (D13)',
  })
  async resolver(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(resolverSolicitudTitularSchema) datos: ResolverSolicitudTitularInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Req() peticion: Request,
  ): Promise<SolicitudTitularRespuesta> {
    const solicitud = await this.resolverSolicitud.ejecutar(params.id, {
      nota: datos.nota,
      usuarioId: usuario.id,
      rol: usuario.rol,
      ip: peticion.ip ?? null,
    });
    return this.aRespuesta(solicitud);
  }

  private aRespuesta(solicitud: SolicitudTitular): SolicitudTitularRespuesta {
    return aRespuestaSolicitud(solicitud, this.clock.ahora());
  }
}
