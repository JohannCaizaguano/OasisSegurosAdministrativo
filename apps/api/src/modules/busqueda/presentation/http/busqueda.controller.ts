import type { BusquedaGlobalRespuesta, BusquedaGlobalQuery } from '@oasis/shared';
import { busquedaGlobalQuerySchema } from '@oasis/shared';
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { BuscarGlobalUseCase } from '../../application/use-cases/buscar-global.use-case';

/** HU-57: buscador global de clientes, pólizas y recibos. */
@ApiTags('busqueda')
@Controller('busqueda')
export class BusquedaController {
  constructor(private readonly buscarGlobal: BuscarGlobalUseCase) {}

  @Get()
  @Roles('ADMIN', 'OPERADOR', 'CLIENTE')
  @ApiOperation({ summary: 'Busca clientes, pólizas y recibos agrupados (HU-57)' })
  buscar(
    @ZodQuery(busquedaGlobalQuerySchema) query: BusquedaGlobalQuery,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<BusquedaGlobalRespuesta> {
    return this.buscarGlobal.ejecutar(query.q, {
      rol: usuario.rol,
      clienteId: usuario.clienteId,
    });
  }
}
