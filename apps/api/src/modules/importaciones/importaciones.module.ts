import { Module } from '@nestjs/common';

import type { ClockPort } from '../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { RegistrarAccionUseCase } from '../auditoria/application/use-cases/auditoria.use-cases';
import { ValidarPagoUseCase } from '../pagos/application/use-cases/validar-pago.use-case';
import { PagosModule } from '../pagos/pagos.module';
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
import { ValidarCargaUseCase } from './application/use-cases/validar-carga.use-case';
import { VistaPreviaImportacionUseCase } from './application/use-cases/vista-previa-importacion.use-case';
import { PrismaImportacionesRepository } from './infrastructure/persistence/prisma-importaciones.repository';
import { RedisAlmacenVistaPreviaAdapter } from './infrastructure/redis/redis-almacen-vista-previa.adapter';
import { SheetJsLectorHojasAdapter } from './infrastructure/sheetjs/lector-hojas-sheetjs.adapter';
import { ImportacionesController } from './presentation/http/importaciones.controller';

@Module({
  // HU-50 (D3): ValidarCargaUseCase reutiliza ValidarPagoUseCase y audita VALIDAR por pago.
  imports: [PagosModule, AuditoriaModule],
  controllers: [ImportacionesController],
  providers: [
    { provide: LECTOR_HOJAS, useClass: SheetJsLectorHojasAdapter },
    { provide: ALMACEN_VISTA_PREVIA, useClass: RedisAlmacenVistaPreviaAdapter },
    { provide: IMPORTACIONES_REPOSITORY, useClass: PrismaImportacionesRepository },
    {
      provide: VistaPreviaImportacionUseCase,
      inject: [
        LECTOR_HOJAS,
        ALMACEN_VISTA_PREVIA,
        IMPORTACIONES_REPOSITORY,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        lector: LectorHojasPort,
        almacen: AlmacenVistaPreviaPort,
        repositorio: ImportacionesRepositoryPort,
        clock: ClockPort,
      ) => new VistaPreviaImportacionUseCase(lector, almacen, repositorio, clock),
    },
    {
      provide: ConfirmarImportacionUseCase,
      inject: [ALMACEN_VISTA_PREVIA, IMPORTACIONES_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (
        almacen: AlmacenVistaPreviaPort,
        repositorio: ImportacionesRepositoryPort,
        clock: ClockPort,
      ) => new ConfirmarImportacionUseCase(almacen, repositorio, clock),
    },
    {
      provide: ValidarCargaUseCase,
      inject: [IMPORTACIONES_REPOSITORY, ValidarPagoUseCase, RegistrarAccionUseCase],
      useFactory: (
        repositorio: ImportacionesRepositoryPort,
        validarPago: ValidarPagoUseCase,
        registrarAccion: RegistrarAccionUseCase,
      ) => new ValidarCargaUseCase(repositorio, validarPago, registrarAccion),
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
