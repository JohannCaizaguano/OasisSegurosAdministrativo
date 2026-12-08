import { Module } from '@nestjs/common';

import { COMPROBADOR_SERVICIOS } from './application/ports/comprobador-servicios.port';
import type { ComprobadorServiciosPort } from './application/ports/comprobador-servicios.port';
import { REGISTRO_TAREAS } from './application/ports/registro-tareas.port';
import type { RegistroTareasPort } from './application/ports/registro-tareas.port';
import { ObtenerEstadoSistemaUseCase } from './application/use-cases/obtener-estado-sistema.use-case';
import { SolicitarEjecucionTareaUseCase } from './application/use-cases/solicitar-ejecucion-tarea.use-case';
import { RedisRegistroTareasAdapter } from './infrastructure/redis/redis-registro-tareas.adapter';
import { ComprobadorServiciosService } from './infrastructure/services/comprobador-servicios.service';
import { SistemaController } from './presentation/http/sistema.controller';

/** HU-56: el API consulta el estado y pide ejecuciones; el worker las atiende. */
@Module({
  controllers: [SistemaController],
  providers: [
    { provide: REGISTRO_TAREAS, useClass: RedisRegistroTareasAdapter },
    { provide: COMPROBADOR_SERVICIOS, useClass: ComprobadorServiciosService },
    {
      provide: ObtenerEstadoSistemaUseCase,
      inject: [COMPROBADOR_SERVICIOS, REGISTRO_TAREAS],
      useFactory: (comprobador: ComprobadorServiciosPort, registro: RegistroTareasPort) =>
        new ObtenerEstadoSistemaUseCase(comprobador, registro),
    },
    {
      provide: SolicitarEjecucionTareaUseCase,
      inject: [REGISTRO_TAREAS],
      useFactory: (registro: RegistroTareasPort) => new SolicitarEjecucionTareaUseCase(registro),
    },
  ],
})
export class SistemaModule {}
