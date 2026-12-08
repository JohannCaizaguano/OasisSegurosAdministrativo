import { Module } from '@nestjs/common';

import { ALMACEN_VISTA_PREVIA } from './application/ports/almacen-vista-previa.port';
import type { AlmacenVistaPreviaPort } from './application/ports/almacen-vista-previa.port';
import { IMPORTACIONES_REPOSITORY } from './application/ports/importaciones.repository.port';
import type { ImportacionesRepositoryPort } from './application/ports/importaciones.repository.port';
import { LECTOR_HOJAS } from './application/ports/lector-hojas.port';
import type { LectorHojasPort } from './application/ports/lector-hojas.port';
import { ConfirmarImportacionUseCase } from './application/use-cases/confirmar-importacion.use-case';
import { ExportarErroresImportacionUseCase } from './application/use-cases/exportar-errores-importacion.use-case';
import { GenerarPlantillaUseCase } from './application/use-cases/generar-plantilla.use-case';
import { ListarImportacionesUseCase } from './application/use-cases/listar-importaciones.use-case';
import { VistaPreviaImportacionUseCase } from './application/use-cases/vista-previa-importacion.use-case';
import { PrismaImportacionesRepository } from './infrastructure/persistence/prisma-importaciones.repository';
import { RedisAlmacenVistaPreviaAdapter } from './infrastructure/redis/redis-almacen-vista-previa.adapter';
import { SheetJsLectorHojasAdapter } from './infrastructure/sheetjs/lector-hojas-sheetjs.adapter';
import { ImportacionesController } from './presentation/http/importaciones.controller';

@Module({
  controllers: [ImportacionesController],
  providers: [
    { provide: LECTOR_HOJAS, useClass: SheetJsLectorHojasAdapter },
    { provide: ALMACEN_VISTA_PREVIA, useClass: RedisAlmacenVistaPreviaAdapter },
    { provide: IMPORTACIONES_REPOSITORY, useClass: PrismaImportacionesRepository },
    {
      provide: VistaPreviaImportacionUseCase,
      inject: [LECTOR_HOJAS, ALMACEN_VISTA_PREVIA, IMPORTACIONES_REPOSITORY],
      useFactory: (
        lector: LectorHojasPort,
        almacen: AlmacenVistaPreviaPort,
        repositorio: ImportacionesRepositoryPort,
      ) => new VistaPreviaImportacionUseCase(lector, almacen, repositorio),
    },
    {
      provide: ConfirmarImportacionUseCase,
      inject: [ALMACEN_VISTA_PREVIA, IMPORTACIONES_REPOSITORY],
      useFactory: (almacen: AlmacenVistaPreviaPort, repositorio: ImportacionesRepositoryPort) =>
        new ConfirmarImportacionUseCase(almacen, repositorio),
    },
    {
      provide: GenerarPlantillaUseCase,
      inject: [LECTOR_HOJAS],
      useFactory: (lector: LectorHojasPort) => new GenerarPlantillaUseCase(lector),
    },
    {
      provide: ListarImportacionesUseCase,
      inject: [IMPORTACIONES_REPOSITORY],
      useFactory: (repositorio: ImportacionesRepositoryPort) =>
        new ListarImportacionesUseCase(repositorio),
    },
    {
      provide: ExportarErroresImportacionUseCase,
      inject: [IMPORTACIONES_REPOSITORY],
      useFactory: (repositorio: ImportacionesRepositoryPort) =>
        new ExportarErroresImportacionUseCase(repositorio),
    },
  ],
})
export class ImportacionesModule {}
