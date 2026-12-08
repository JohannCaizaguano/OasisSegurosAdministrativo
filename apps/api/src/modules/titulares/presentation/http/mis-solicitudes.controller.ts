import type {
  CrearMiSolicitudClienteInput,
  ListarSolicitudesTitularQuery,
  ListarSolicitudesTitularRespuesta,
  SolicitudTitular as SolicitudTitularRespuesta,
} from '@oasis/shared';
import { crearMiSolicitudClienteSchema, listarSolicitudesTitularQuerySchema } from '@oasis/shared';
import { Controller, Get, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodBody, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import {
  ListarMisSolicitudesUseCase,
  RegistrarMiSolicitudUseCase,
} from '../../application/use-cases/mis-solicitudes.use-cases';
import { aRespuestaSolicitud } from './solicitud-titular.respuesta';

/** HU-84: solicitudes del titular desde el portal del cliente (siempre las suyas, RN-07). */
@ApiTags('mis-solicitudes')
@Controller('mis-solicitudes')
@Roles('CLIENTE')
export class MisSolicitudesController {
  constructor(
    private readonly registrarSolicitud: RegistrarMiSolicitudUseCase,
    private readonly listarSolicitudes: ListarMisSolicitudesUseCase,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
  ) {}

  @Post()
  @Auditar('CREAR', 'SolicitudTitular')
  @ApiOperation({ summary: 'Registra la solicitud del cliente autenticado con plazo de 10 días' })
  async crear(
    @ZodBody(crearMiSolicitudClienteSchema) datos: CrearMiSolicitudClienteInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<SolicitudTitularRespuesta> {
    const solicitud = await this.registrarSolicitud.ejecutar(usuario.clienteId, datos);
    return aRespuestaSolicitud(solicitud, this.clock.ahora());
  }

  @Get()
  @ApiOperation({ summary: 'Lista las solicitudes del cliente autenticado' })
  async listar(
    @ZodQuery(listarSolicitudesTitularQuerySchema) query: ListarSolicitudesTitularQuery,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ListarSolicitudesTitularRespuesta> {
    const pagina = await this.listarSolicitudes.ejecutar(usuario.clienteId, query);
    return {
      data: pagina.items.map((solicitud) => aRespuestaSolicitud(solicitud, this.clock.ahora())),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }
}
