import type { MiRecibo, ReciboImprimible } from '@oasis/shared';
import { estadoReciboSchema, idUuidParamSchema, paginacionQuerySchema } from '@oasis/shared';
import { Controller, Get, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarPdfRecibo } from '../../../../common/pdf/generador-pdf';
import { ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { ObtenerReciboImprimibleUseCase } from '../../application/use-cases/obtener-recibo-imprimible.use-case';
import {
  ListarRecibosDeClienteUseCase,
  ObtenerReciboDeClienteUseCase,
} from '../../application/use-cases/recibos-del-cliente.use-cases';

/** D19: el portal solo pagina y filtra por estado; el cliente nunca se elige por query. */
const listarMisRecibosQuerySchema = paginacionQuerySchema.extend({
  estado: estadoReciboSchema.optional(),
});

@ApiTags('recibos')
@Controller('mis-recibos')
@Roles('CLIENTE')
export class MisRecibosController {
  constructor(
    private readonly obtenerImprimible: ObtenerReciboImprimibleUseCase,
    private readonly listarRecibos: ListarRecibosDeClienteUseCase,
    private readonly obtenerRecibo: ObtenerReciboDeClienteUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista los recibos del cliente autenticado' })
  async listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodQuery(listarMisRecibosQuerySchema)
    query: { page: number; pageSize: number; estado?: MiRecibo['estado'] },
  ): Promise<{ data: MiRecibo[]; meta: Record<string, number> }> {
    const pagina = await this.listarRecibos.ejecutar(usuario.clienteId, {
      pagina: query.page,
      porPagina: query.pageSize,
      estado: query.estado,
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

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de un recibo del cliente autenticado (ajeno → 404)' })
  obtener(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<MiRecibo> {
    return this.obtenerRecibo.ejecutar(params.id, usuario.clienteId);
  }

  @Get(':id/imprimible')
  @ApiOperation({ summary: 'Recibo imprimible del cliente autenticado (HU-25; ajeno → 404)' })
  imprimible(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ReciboImprimible> {
    return this.obtenerImprimible.ejecutar(params.id, { clienteId: usuario.clienteId });
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Descarga en PDF un recibo propio (RN-07; ajeno → 404)' })
  async pdf(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const imprimible = await this.obtenerImprimible.ejecutar(params.id, {
      clienteId: usuario.clienteId,
    });
    const buffer = await generarPdfRecibo(imprimible);
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `inline; filename="recibo-${imprimible.codigo}.pdf"`,
      length: buffer.length,
    });
  }
}
