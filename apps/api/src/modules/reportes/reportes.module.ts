import { Module } from '@nestjs/common';

import type { ClockPort } from '../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import {
  INDICADORES_REPOSITORY_PORT,
  type IndicadoresRepositoryPort,
} from './application/ports/indicadores.repository.port';
import {
  REPORTES_REPOSITORY_PORT,
  type ReportesRepositoryPort,
} from './application/ports/reportes.repository.port';
import { ObtenerIndicadoresClienteUseCase } from './application/use-cases/obtener-indicadores-cliente.use-case';
import { ObtenerIndicadoresPersonalUseCase } from './application/use-cases/obtener-indicadores-personal.use-case';
import {
  ObtenerCarteraVencidaUseCase,
  ObtenerConciliacionAseguradoraUseCase,
} from './application/use-cases/reportes.use-cases';
import { PrismaIndicadoresRepository } from './infrastructure/persistence/prisma-indicadores.repository';
import { PrismaReportesRepository } from './infrastructure/persistence/prisma-reportes.repository';
import {
  IndicadoresController,
  MisIndicadoresController,
} from './presentation/http/indicadores.controller';
import { ReportesController } from './presentation/http/reportes.controller';

@Module({
  controllers: [IndicadoresController, MisIndicadoresController, ReportesController],
  providers: [
    { provide: INDICADORES_REPOSITORY_PORT, useClass: PrismaIndicadoresRepository },
    { provide: REPORTES_REPOSITORY_PORT, useClass: PrismaReportesRepository },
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
    {
      provide: ObtenerConciliacionAseguradoraUseCase,
      inject: [REPORTES_REPOSITORY_PORT],
      useFactory: (repo: ReportesRepositoryPort) => new ObtenerConciliacionAseguradoraUseCase(repo),
    },
    {
      provide: ObtenerCarteraVencidaUseCase,
      inject: [REPORTES_REPOSITORY_PORT, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: ReportesRepositoryPort, clock: ClockPort) =>
        new ObtenerCarteraVencidaUseCase(repo, clock),
    },
  ],
})
export class ReportesModule {}
