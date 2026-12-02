import { Module } from '@nestjs/common';

import type { ClockPort } from '../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import {
  INDICADORES_REPOSITORY_PORT,
  type IndicadoresRepositoryPort,
} from './application/ports/indicadores.repository.port';
import { ObtenerIndicadoresClienteUseCase } from './application/use-cases/obtener-indicadores-cliente.use-case';
import { ObtenerIndicadoresPersonalUseCase } from './application/use-cases/obtener-indicadores-personal.use-case';
import { PrismaIndicadoresRepository } from './infrastructure/persistence/prisma-indicadores.repository';
import {
  IndicadoresController,
  MisIndicadoresController,
} from './presentation/http/indicadores.controller';

@Module({
  controllers: [IndicadoresController, MisIndicadoresController],
  providers: [
    { provide: INDICADORES_REPOSITORY_PORT, useClass: PrismaIndicadoresRepository },
    {
      provide: ObtenerIndicadoresPersonalUseCase,
      inject: [INDICADORES_REPOSITORY_PORT, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: IndicadoresRepositoryPort, clock: ClockPort) =>
        new ObtenerIndicadoresPersonalUseCase(repo, clock),
    },
    {
      provide: ObtenerIndicadoresClienteUseCase,
      inject: [INDICADORES_REPOSITORY_PORT, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: IndicadoresRepositoryPort, clock: ClockPort) =>
        new ObtenerIndicadoresClienteUseCase(repo, clock),
    },
  ],
})
export class ReportesModule {}
