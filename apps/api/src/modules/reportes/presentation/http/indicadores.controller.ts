import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ObtenerIndicadoresClienteUseCase } from '../../application/use-cases/obtener-indicadores-cliente.use-case';
import { ObtenerIndicadoresPersonalUseCase } from '../../application/use-cases/obtener-indicadores-personal.use-case';

@ApiTags('indicadores')
@Controller('indicadores')
export class IndicadoresController {
  constructor(private readonly obtenerIndicadores: ObtenerIndicadoresPersonalUseCase) {}

  @Get()
  @Roles('ADMIN', 'OPERADOR')
  @ApiOperation({ summary: 'Indicadores del panel del personal (HU-30)' })
  obtener() {
    return this.obtenerIndicadores.ejecutar();
  }
}

@ApiTags('indicadores')
@Controller('mis-indicadores')
export class MisIndicadoresController {
  constructor(private readonly obtenerIndicadores: ObtenerIndicadoresClienteUseCase) {}

  @Get()
  @Roles('CLIENTE')
  @ApiOperation({ summary: 'Indicadores del portal del cliente autenticado' })
  obtener(@UsuarioActual() usuario: UsuarioAutenticado) {
    return this.obtenerIndicadores.ejecutar(usuario.clienteId);
  }
}
