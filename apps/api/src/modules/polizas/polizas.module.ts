import { Module } from '@nestjs/common';

import { ArchivosModule } from '../../common/archivos/archivos.module';
import {
  ALMACEN_ARCHIVOS_PORT,
  type AlmacenArchivosPort,
} from '../../shared-kernel/almacen-archivos.port';
import type { ClockPort } from '../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import {
  COLA_NOTIFICACIONES_PORT,
  type ColaNotificacionesPort,
} from '../notificaciones/application/ports/cola-notificaciones.port';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { DEDUPLICADOR_RECORDATORIOS } from './application/ports/deduplicador-recordatorios.port';
import type { DeduplicadorRecordatoriosPort } from './application/ports/deduplicador-recordatorios.port';
import { POLIZAS_REPOSITORY } from './application/ports/polizas.repository.port';
import {
  DefinirPlanCuotasUseCase,
  ObtenerPlanCuotasUseCase,
  ReprogramarCuotasUseCase,
} from './application/use-cases/cuotas.use-cases';
import {
  AdjuntarDocumentoPolizaUseCase,
  DesactivarDocumentoPolizaUseCase,
  DescargarDocumentoPolizaUseCase,
  ListarDocumentosPolizaUseCase,
} from './application/use-cases/documentos-poliza.use-cases';
import {
  CrearGestionCobranzaUseCase,
  ListarGestionesCobranzaUseCase,
} from './application/use-cases/gestiones-cobranza.use-cases';
import { EnviarRecordatoriosCuotasUseCase } from './application/use-cases/enviar-recordatorios-cuotas.use-case';
import { ListarCarteraUseCase } from './application/use-cases/listar-cartera.use-case';
import {
  ActualizarPolizaUseCase,
  CambiarEstadoPolizaUseCase,
  CrearPolizaUseCase,
  ListarPolizasDeClienteUseCase,
  ListarPolizasUseCase,
  ListarRamosUseCase,
  ObtenerPolizaDeClienteUseCase,
  ObtenerPolizaUseCase,
  RenovarPolizaUseCase,
} from './application/use-cases/polizas.use-cases';
import {
  ActualizarRamoUseCase,
  CambiarEstadoRamoUseCase,
  CrearRamoUseCase,
  ListarRamosCatalogoUseCase,
} from './application/use-cases/ramos.use-cases';
import { PrismaPolizasRepository } from './infrastructure/persistence/prisma-polizas.repository';
import { RedisDeduplicadorRecordatoriosAdapter } from './infrastructure/redis/redis-deduplicador-recordatorios.adapter';
import { CarteraController, CuotasController } from './presentation/http/cuotas.controller';
import {
  DocumentosPolizaController,
  MisDocumentosPolizaController,
} from './presentation/http/documentos-poliza.controller';
import { MisPolizasController, PolizasController } from './presentation/http/polizas.controller';
import { RamosController } from './presentation/http/ramos.controller';

@Module({
  imports: [ArchivosModule, NotificacionesModule],
  controllers: [
    PolizasController,
    MisPolizasController,
    RamosController,
    CuotasController,
    CarteraController,
    DocumentosPolizaController,
    MisDocumentosPolizaController,
  ],
  providers: [
    { provide: POLIZAS_REPOSITORY, useClass: PrismaPolizasRepository },
    // HU-40: recordatorios de cuotas. La tarea que los programa vive solo en el worker.
    { provide: DEDUPLICADOR_RECORDATORIOS, useClass: RedisDeduplicadorRecordatoriosAdapter },
    {
      provide: EnviarRecordatoriosCuotasUseCase,
      inject: [
        POLIZAS_REPOSITORY,
        DEDUPLICADOR_RECORDATORIOS,
        COLA_NOTIFICACIONES_PORT,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        repo: PrismaPolizasRepository,
        deduplicador: DeduplicadorRecordatoriosPort,
        cola: ColaNotificacionesPort,
        clock: ClockPort,
      ) => new EnviarRecordatoriosCuotasUseCase(repo, deduplicador, cola, clock),
    },
    {
      provide: CrearPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new CrearPolizaUseCase(repo),
    },
    {
      provide: ListarPolizasUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ListarPolizasUseCase(repo),
    },
    {
      provide: ListarPolizasDeClienteUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ListarPolizasDeClienteUseCase(repo),
    },
    {
      provide: ObtenerPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ObtenerPolizaUseCase(repo),
    },
    {
      provide: ObtenerPolizaDeClienteUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ObtenerPolizaDeClienteUseCase(repo),
    },
    {
      provide: ActualizarPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ActualizarPolizaUseCase(repo),
    },
    {
      provide: CambiarEstadoPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new CambiarEstadoPolizaUseCase(repo),
    },
    {
      provide: RenovarPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new RenovarPolizaUseCase(repo),
    },
    {
      provide: ListarRamosUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ListarRamosUseCase(repo),
    },
    {
      provide: ListarRamosCatalogoUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ListarRamosCatalogoUseCase(repo),
    },
    {
      provide: CrearRamoUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new CrearRamoUseCase(repo),
    },
    {
      provide: ActualizarRamoUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ActualizarRamoUseCase(repo),
    },
    {
      provide: CambiarEstadoRamoUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new CambiarEstadoRamoUseCase(repo),
    },
    {
      provide: ObtenerPlanCuotasUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ObtenerPlanCuotasUseCase(repo),
    },
    {
      provide: DefinirPlanCuotasUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new DefinirPlanCuotasUseCase(repo),
    },
    {
      provide: ReprogramarCuotasUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ReprogramarCuotasUseCase(repo),
    },
    {
      provide: ListarCarteraUseCase,
      inject: [POLIZAS_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaPolizasRepository, clock: ClockPort) =>
        new ListarCarteraUseCase(repo, clock),
    },
    {
      provide: ListarGestionesCobranzaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ListarGestionesCobranzaUseCase(repo),
    },
    {
      provide: CrearGestionCobranzaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new CrearGestionCobranzaUseCase(repo),
    },
    {
      provide: AdjuntarDocumentoPolizaUseCase,
      inject: [POLIZAS_REPOSITORY, ALMACEN_ARCHIVOS_PORT],
      useFactory: (repo: PrismaPolizasRepository, almacen: AlmacenArchivosPort) =>
        new AdjuntarDocumentoPolizaUseCase(repo, almacen),
    },
    {
      provide: ListarDocumentosPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new ListarDocumentosPolizaUseCase(repo),
    },
    {
      provide: DescargarDocumentoPolizaUseCase,
      inject: [POLIZAS_REPOSITORY, ALMACEN_ARCHIVOS_PORT],
      useFactory: (repo: PrismaPolizasRepository, almacen: AlmacenArchivosPort) =>
        new DescargarDocumentoPolizaUseCase(repo, almacen),
    },
    {
      provide: DesactivarDocumentoPolizaUseCase,
      inject: [POLIZAS_REPOSITORY],
      useFactory: (repo: PrismaPolizasRepository) => new DesactivarDocumentoPolizaUseCase(repo),
    },
  ],
  exports: [POLIZAS_REPOSITORY],
})
export class PolizasModule {}
