import {
  actualizarRamoSchema,
  crearRamoSchema,
  idUuidParamSchema,
  type ActualizarRamoInput,
  type CrearRamoInput,
} from '@oasis/shared';
import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { ListarRamosUseCase } from '../../application/use-cases/polizas.use-cases';
import {
  ActualizarRamoUseCase,
  CambiarEstadoRamoUseCase,
  CrearRamoUseCase,
  ListarRamosCatalogoUseCase,
} from '../../application/use-cases/ramos.use-cases';

const listarRamosQuerySchema = z.object({
  incluirInactivos: z.enum(['true', 'false']).optional(),
});

@ApiTags('ramos')
@Controller('ramos')
export class RamosController {
  constructor(
    private readonly listarRamos: ListarRamosUseCase,
    private readonly listarRamosCatalogo: ListarRamosCatalogoUseCase,
    private readonly crearRamo: CrearRamoUseCase,
    private readonly actualizarRamo: ActualizarRamoUseCase,
    private readonly cambiarEstadoRamo: CambiarEstadoRamoUseCase,
  ) {}

  @Get()
  @Roles('ADMIN', 'OPERADOR')
  @ApiOperation({ summary: 'Lista los ramos del catálogo (activos o todos para ADMIN)' })
  async listar(
    @ZodQuery(listarRamosQuerySchema) query: { incluirInactivos?: 'true' | 'false' },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    if (query.incluirInactivos === 'true' && usuario.rol === 'ADMIN') {
      return this.listarRamosCatalogo.ejecutar(true);
    }
    return this.listarRamos.ejecutar();
  }

  @Post()
  @Roles('ADMIN')
  @Auditar('CREAR', 'Poliza')
  @ApiOperation({ summary: 'Crea un ramo en el catálogo (ADMIN)' })
  async crear(@ZodBody(crearRamoSchema) datos: CrearRamoInput) {
    return this.crearRamo.ejecutar(datos);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @Auditar('MODIFICAR', 'Poliza')
  @ApiOperation({ summary: 'Actualiza un ramo del catálogo (ADMIN)' })
  async actualizar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(actualizarRamoSchema) datos: ActualizarRamoInput,
  ) {
    return this.actualizarRamo.ejecutar(params.id, datos);
  }

  @Post(':id/desactivar')
  @Roles('ADMIN')
  @Auditar('DESACTIVAR', 'Poliza')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva un ramo del catálogo sin eliminarlo (ADMIN, RN-09)' })
  async desactivar(@ZodParam(idUuidParamSchema) params: { id: string }) {
    return this.cambiarEstadoRamo.ejecutar(params.id, false);
  }

  @Post(':id/reactivar')
  @Roles('ADMIN')
  @Auditar('REACTIVAR', 'Poliza')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactiva un ramo del catálogo (ADMIN)' })
  async reactivar(@ZodParam(idUuidParamSchema) params: { id: string }) {
    return this.cambiarEstadoRamo.ejecutar(params.id, true);
  }
}
