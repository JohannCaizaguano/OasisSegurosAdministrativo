import {
  actualizarMetodoPagoSchema,
  crearMetodoPagoSchema,
  idUuidParamSchema,
  type ActualizarMetodoPagoInput,
  type CrearMetodoPagoInput,
} from '@oasis/shared';
import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import {
  ActualizarMetodoPagoUseCase,
  CambiarEstadoMetodoPagoUseCase,
  CrearMetodoPagoUseCase,
  ListarMetodosPagoUseCase,
} from '../../application/use-cases/metodos-pago.use-cases';

const listarMetodosPagoQuerySchema = z.object({
  incluirInactivos: z.enum(['true', 'false']).optional(),
});

@ApiTags('metodos-pago')
@Controller('metodos-pago')
export class MetodosPagoController {
  constructor(
    private readonly listarMetodosPago: ListarMetodosPagoUseCase,
    private readonly crearMetodoPago: CrearMetodoPagoUseCase,
    private readonly actualizarMetodoPago: ActualizarMetodoPagoUseCase,
    private readonly cambiarEstadoMetodoPago: CambiarEstadoMetodoPagoUseCase,
  ) {}

  @Get()
  @Roles('ADMIN', 'OPERADOR')
  @ApiOperation({ summary: 'Lista los métodos de pago del catálogo' })
  async listar(
    @ZodQuery(listarMetodosPagoQuerySchema) query: { incluirInactivos?: 'true' | 'false' },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    const incluirInactivos = query.incluirInactivos === 'true' && usuario.rol === 'ADMIN';
    return this.listarMetodosPago.ejecutar(incluirInactivos);
  }

  @Post()
  @Roles('ADMIN')
  @Auditar('CREAR', 'Pago')
  @ApiOperation({ summary: 'Crea un método de pago en el catálogo (ADMIN)' })
  async crear(@ZodBody(crearMetodoPagoSchema) datos: CrearMetodoPagoInput) {
    return this.crearMetodoPago.ejecutar(datos);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @Auditar('MODIFICAR', 'Pago')
  @ApiOperation({ summary: 'Actualiza un método de pago del catálogo (ADMIN)' })
  async actualizar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(actualizarMetodoPagoSchema) datos: ActualizarMetodoPagoInput,
  ) {
    return this.actualizarMetodoPago.ejecutar(params.id, datos);
  }

  @Post(':id/desactivar')
  @Roles('ADMIN')
  @Auditar('DESACTIVAR', 'Pago')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva un método de pago sin eliminarlo (ADMIN, RN-09)' })
  async desactivar(@ZodParam(idUuidParamSchema) params: { id: string }) {
    return this.cambiarEstadoMetodoPago.ejecutar(params.id, false);
  }

  @Post(':id/reactivar')
  @Roles('ADMIN')
  @Auditar('REACTIVAR', 'Pago')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactiva un método de pago (ADMIN)' })
  async reactivar(@ZodParam(idUuidParamSchema) params: { id: string }) {
    return this.cambiarEstadoMetodoPago.ejecutar(params.id, true);
  }
}
