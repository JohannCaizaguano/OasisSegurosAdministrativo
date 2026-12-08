import { Module } from '@nestjs/common';

import { BUSQUEDA_REPOSITORY } from './application/ports/busqueda.repository.port';
import type { BusquedaRepositoryPort } from './application/ports/busqueda.repository.port';
import { BuscarGlobalUseCase } from './application/use-cases/buscar-global.use-case';
import { PrismaBusquedaRepository } from './infrastructure/persistence/prisma-busqueda.repository';
import { BusquedaController } from './presentation/http/busqueda.controller';

@Module({
  controllers: [BusquedaController],
  providers: [
    { provide: BUSQUEDA_REPOSITORY, useClass: PrismaBusquedaRepository },
    {
      provide: BuscarGlobalUseCase,
      inject: [BUSQUEDA_REPOSITORY],
      useFactory: (repositorio: BusquedaRepositoryPort) => new BuscarGlobalUseCase(repositorio),
    },
  ],
})
export class BusquedaModule {}
