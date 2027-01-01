import { Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { ArchivosModule } from '../../common/archivos/archivos.module';
import {
  ALMACEN_ARCHIVOS_PORT,
  type AlmacenArchivosPort,
} from '../../shared-kernel/almacen-archivos.port';
import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import type { ClockPort } from '../../shared-kernel/clock.port';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { RegistrarAccionUseCase } from '../auditoria/application/use-cases/auditoria.use-cases';
import { COLA_NOTIFICACIONES_PORT } from '../notificaciones/application/ports/cola-notificaciones.port';
import type { ColaNotificacionesPort } from '../notificaciones/application/ports/cola-notificaciones.port';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { COLA_ANCLAJE, type ColaAnclajePort } from '../recibos/application/ports/cola-anclaje.port';
import { EmitirReciboUseCase } from '../recibos/application/use-cases/emitir-recibo.use-case';
import { RecibosModule } from '../recibos/recibos.module';
import { PAGOS_REPOSITORY } from './application/ports/pagos.repository.port';
import { ActualizarPagoUseCase } from './application/use-cases/actualizar-pago.use-case';
import { ListarPagosDeClienteUseCase } from './application/use-cases/listar-pagos-de-cliente.use-case';
import {
  CrearPagoUseCase,
  ListarPagosUseCase,
  RechazarPagoUseCase,
} from './application/use-cases/pagos.use-cases';
import {
  ActualizarMetodoPagoUseCase,
  CambiarEstadoMetodoPagoUseCase,
  CrearMetodoPagoUseCase,
  ListarMetodosPagoUseCase,
} from './application/use-cases/metodos-pago.use-cases';
import { ObtenerPagoDeClienteUseCase } from './application/use-cases/obtener-pago-de-cliente.use-case';
import { ObtenerPagoUseCase } from './application/use-cases/obtener-pago.use-case';
import {
  DescargarComprobantePagoUseCase,
  ReportarPagoClienteUseCase,
} from './application/use-cases/reportar-pago-cliente.use-case';
import { ValidarPagoUseCase } from './application/use-cases/validar-pago.use-case';
import { ValidarPagosLoteUseCase } from './application/use-cases/validar-pagos-lote.use-case';
import { PrismaPagosRepository } from './infrastructure/persistence/prisma-pagos.repository';
import { MetodosPagoController } from './presentation/http/metodos-pago.controller';
import { MisPagosController, PagosController } from './presentation/http/pagos.controller';

@Module({
  // HU-39 (D16): validar y rechazar encolan el aviso al cliente en la cola de notificaciones.
  // HU-71: la validación en lote escribe una entrada individual de auditoría por pago validado.
  imports: [RecibosModule, NotificacionesModule, AuditoriaModule, ArchivosModule],
  controllers: [PagosController, MisPagosController, MetodosPagoController],
  providers: [
    { provide: PAGOS_REPOSITORY, useClass: PrismaPagosRepository },
    {
      provide: CrearPagoUseCase,
      inject: [PAGOS_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaPagosRepository, clock: ClockPort) =>
        new CrearPagoUseCase(repo, clock),
    },
    {
      provide: ActualizarPagoUseCase,
      inject: [PAGOS_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaPagosRepository, clock: ClockPort) =>
        new ActualizarPagoUseCase(repo, clock),
    },
    {
      provide: ReportarPagoClienteUseCase,
      inject: [PAGOS_REPOSITORY, ALMACEN_ARCHIVOS_PORT, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaPagosRepository, almacen: AlmacenArchivosPort, clock: ClockPort) =>
        new ReportarPagoClienteUseCase(repo, almacen, clock),
    },
    {
      provide: DescargarComprobantePagoUseCase,
      inject: [PAGOS_REPOSITORY, ALMACEN_ARCHIVOS_PORT],
      useFactory: (repo: PrismaPagosRepository, almacen: AlmacenArchivosPort) =>
        new DescargarComprobantePagoUseCase(repo, almacen),
    },
    {
      provide: ListarPagosUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new ListarPagosUseCase(repo),
    },
    {
      provide: ObtenerPagoUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new ObtenerPagoUseCase(repo),
    },
    {
      provide: ListarPagosDeClienteUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new ListarPagosDeClienteUseCase(repo),
    },
    {
      provide: ObtenerPagoDeClienteUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new ObtenerPagoDeClienteUseCase(repo),
    },
    {
      provide: RechazarPagoUseCase,
      inject: [PAGOS_REPOSITORY, COLA_NOTIFICACIONES_PORT, PinoLogger],
      useFactory: (repo: PrismaPagosRepository, cola: ColaNotificacionesPort, logger: PinoLogger) =>
        new RechazarPagoUseCase(repo, cola, logger),
    },
    {
      provide: ValidarPagoUseCase,
      inject: [
        PAGOS_REPOSITORY,
        EmitirReciboUseCase,
        COLA_ANCLAJE,
        TOKENS_TRANSVERSALES.CLOCK,
        COLA_NOTIFICACIONES_PORT,
        PinoLogger,
      ],
      useFactory: (
        repo: PrismaPagosRepository,
        emitir: EmitirReciboUseCase,
        cola: ColaAnclajePort,
        clock: ClockPort,
        colaNotificaciones: ColaNotificacionesPort,
        logger: PinoLogger,
      ) => new ValidarPagoUseCase(repo, emitir, cola, clock, colaNotificaciones, logger),
    },
    {
      provide: ValidarPagosLoteUseCase,
      inject: [ValidarPagoUseCase, RegistrarAccionUseCase],
      useFactory: (validarPago: ValidarPagoUseCase, registrarAccion: RegistrarAccionUseCase) =>
        new ValidarPagosLoteUseCase(validarPago, registrarAccion),
    },
    {
      provide: ListarMetodosPagoUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new ListarMetodosPagoUseCase(repo),
    },
    {
      provide: CrearMetodoPagoUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new CrearMetodoPagoUseCase(repo),
    },
    {
      provide: ActualizarMetodoPagoUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new ActualizarMetodoPagoUseCase(repo),
    },
    {
      provide: CambiarEstadoMetodoPagoUseCase,
      inject: [PAGOS_REPOSITORY],
      useFactory: (repo: PrismaPagosRepository) => new CambiarEstadoMetodoPagoUseCase(repo),
    },
  ],
  exports: [ValidarPagoUseCase],
})
export class PagosModule {}
