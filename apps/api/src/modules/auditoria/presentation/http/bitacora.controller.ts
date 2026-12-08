import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ListarBitacoraQuery, RegistroBitacora, RespuestaPaginada } from '@oasis/shared';
import { listarBitacoraQuerySchema } from '@oasis/shared';

import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import { Roles } from '../../../../common/auth/decorators';
import { ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import {
  ListarBitacoraUseCase,
  ListarUsuariosBitacoraUseCase,
} from '../../application/use-cases/auditoria.use-cases';

@ApiTags('auditoria')
@Controller('bitacora')
@Roles('ADMIN')
export class BitacoraController {
  constructor(
    private readonly listarBitacora: ListarBitacoraUseCase,
    private readonly listarUsuariosBitacora: ListarUsuariosBitacoraUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Consulta la bitácora de auditoría con filtros (ADMIN)' })
  async listar(
    @ZodQuery(listarBitacoraQuerySchema) query: ListarBitacoraQuery,
  ): Promise<RespuestaPaginada<RegistroBitacora>> {
    const pagina = await this.listarBitacora.ejecutar({
      pagina: query.page,
      porPagina: query.pageSize,
      usuarioId: query.usuarioId,
      accion: query.accion,
      entidad: query.entidad,
      entidadId: query.entidadId,
      desde: query.desde,
      hasta: query.hasta,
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

  @Get('exportar')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="bitacora.csv"')
  @ApiOperation({ summary: 'Exporta la bitácora filtrada a CSV seguro (HU-85)' })
  async exportar(@ZodQuery(listarBitacoraQuerySchema) query: ListarBitacoraQuery): Promise<string> {
    // ponytail: tope de 10 000 filas en memoria; pasar a streaming si la bitácora crece más.
    const pagina = await this.listarBitacora.ejecutar({
      pagina: 1,
      porPagina: 10_000,
      usuarioId: query.usuarioId,
      accion: query.accion,
      entidad: query.entidad,
      entidadId: query.entidadId,
      desde: query.desde,
      hasta: query.hasta,
    });
    return generarCsvSeguro(
      ['Fecha', 'Usuario', 'Acción', 'Entidad', 'Entidad ID', 'IP', 'Detalle'],
      pagina.items.map((registro) => [
        registro.creadoEn,
        // HU-85: una acción del sistema no tiene usuario y se exporta como «Sistema».
        registro.usuarioEmail ?? 'Sistema',
        registro.accion,
        registro.entidad,
        registro.entidadId ?? '',
        registro.ip ?? '',
        registro.detalle ? JSON.stringify(registro.detalle) : '',
      ]),
    );
  }

  @Get('usuarios')
  @ApiOperation({ summary: 'Lista los usuarios que aparecen en la bitácora (ADMIN)' })
  async usuarios() {
    return this.listarUsuariosBitacora.ejecutar();
  }
}
