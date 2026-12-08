import type { EstadoSistemaRespuesta } from '@oasis/shared';
import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles } from '../../../../common/auth/decorators';
import { ZodParamCampo } from '../../../../common/pipes/zod-validation.pipe';
import { ObtenerEstadoSistemaUseCase } from '../../application/use-cases/obtener-estado-sistema.use-case';
import { SolicitarEjecucionTareaUseCase } from '../../application/use-cases/solicitar-ejecucion-tarea.use-case';

/** HU-56: estado de los servicios y ejecución manual de las tareas programadas (ADMIN). */
@ApiTags('sistema')
@Controller('sistema')
@Roles('ADMIN')
export class SistemaController {
  constructor(
    private readonly obtenerEstado: ObtenerEstadoSistemaUseCase,
    private readonly solicitarEjecucion: SolicitarEjecucionTareaUseCase,
  ) {}

  @Get('estado')
  @ApiOperation({ summary: 'Estado de API, base, Redis, worker y red, y de las tareas (HU-56)' })
  estado(): Promise<EstadoSistemaRespuesta> {
    return this.obtenerEstado.ejecutar();
  }

  @Post('tareas/:nombre/ejecutar')
  @Auditar('EJECUTAR', 'TareaSistema')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Pide al worker que ejecute ahora una tarea programada (HU-56)' })
  async ejecutarTarea(
    @ZodParamCampo('nombre', z.string().trim().min(1).max(60)) nombre: string,
  ): Promise<{ id: string; nombre: string; solicitada: true }> {
    const tarea = await this.solicitarEjecucion.ejecutar(nombre);
    // `id` = nombre de la tarea: deja rastro de cuál se ejecutó en la bitácora.
    return { id: tarea.nombre, nombre: tarea.nombre, solicitada: true };
  }
}
