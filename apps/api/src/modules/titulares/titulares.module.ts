import { Module } from '@nestjs/common';

import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import type { ClockPort } from '../../shared-kernel/clock.port';
import { ALMACEN_SESIONES } from '../auth/application/ports/almacen-sesiones.port';
import type { AlmacenSesionesPort } from '../auth/application/ports/almacen-sesiones.port';
import { AuthModule } from '../auth/auth.module';
import { RegistrarAccionUseCase } from '../auditoria/application/use-cases/auditoria.use-cases';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { SOLICITUDES_TITULAR_REPOSITORY } from './application/ports/solicitudes-titular.repository.port';
import { AnonimizarClienteUseCase } from './application/use-cases/anonimizar-cliente.use-case';
import { ExportarDatosTitularUseCase } from './application/use-cases/exportar-datos-titular.use-case';
import { ListarSolicitudesUseCase } from './application/use-cases/listar-solicitudes.use-case';
import {
  ListarMisSolicitudesUseCase,
  RegistrarMiSolicitudUseCase,
} from './application/use-cases/mis-solicitudes.use-cases';
import { RegistrarSolicitudUseCase } from './application/use-cases/registrar-solicitud.use-case';
import { ResolverSolicitudUseCase } from './application/use-cases/resolver-solicitud.use-case';
import { PrismaSolicitudesTitularRepository } from './infrastructure/persistence/prisma-solicitudes-titular.repository';
import { MisSolicitudesController } from './presentation/http/mis-solicitudes.controller';
import { SolicitudesTitularController } from './presentation/http/solicitudes-titular.controller';

@Module({
  // D13: la eliminación reutiliza el cierre de sesiones de auth y la bitácora de HU-45.
  imports: [AuthModule, AuditoriaModule],
  controllers: [SolicitudesTitularController, MisSolicitudesController],
  providers: [
    { provide: SOLICITUDES_TITULAR_REPOSITORY, useClass: PrismaSolicitudesTitularRepository },
    {
      provide: AnonimizarClienteUseCase,
      inject: [
        SOLICITUDES_TITULAR_REPOSITORY,
        ALMACEN_SESIONES,
        RegistrarAccionUseCase,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        repo: PrismaSolicitudesTitularRepository,
        sesiones: AlmacenSesionesPort,
        auditoria: RegistrarAccionUseCase,
        clock: ClockPort,
      ) => new AnonimizarClienteUseCase(repo, sesiones, auditoria, clock),
    },
    {
      provide: RegistrarSolicitudUseCase,
      inject: [SOLICITUDES_TITULAR_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaSolicitudesTitularRepository, clock: ClockPort) =>
        new RegistrarSolicitudUseCase(repo, clock),
    },
    {
      provide: ListarSolicitudesUseCase,
      inject: [SOLICITUDES_TITULAR_REPOSITORY],
      useFactory: (repo: PrismaSolicitudesTitularRepository) => new ListarSolicitudesUseCase(repo),
    },
    // HU-84: el portal del CLIENTE reutiliza los mismos casos de uso con su cliente (RN-07).
    {
      provide: RegistrarMiSolicitudUseCase,
      inject: [RegistrarSolicitudUseCase],
      useFactory: (registrar: RegistrarSolicitudUseCase) =>
        new RegistrarMiSolicitudUseCase(registrar),
    },
    {
      provide: ListarMisSolicitudesUseCase,
      inject: [ListarSolicitudesUseCase],
      useFactory: (listar: ListarSolicitudesUseCase) => new ListarMisSolicitudesUseCase(listar),
    },
    {
      provide: ResolverSolicitudUseCase,
      inject: [
        SOLICITUDES_TITULAR_REPOSITORY,
        AnonimizarClienteUseCase,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        repo: PrismaSolicitudesTitularRepository,
        anonimizar: AnonimizarClienteUseCase,
        clock: ClockPort,
      ) => new ResolverSolicitudUseCase(repo, anonimizar, clock),
    },
    {
      provide: ExportarDatosTitularUseCase,
      inject: [SOLICITUDES_TITULAR_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaSolicitudesTitularRepository, clock: ClockPort) =>
        new ExportarDatosTitularUseCase(repo, clock),
    },
  ],
})
export class TitularesModule {}
