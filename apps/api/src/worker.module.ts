import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { opcionesLogger } from './app.module';
import { AppConfigModule } from './config/config.module';
import { BlockchainModule } from './infrastructure/blockchain/blockchain.module';
import { CuentaOperadoraModule } from './infrastructure/blockchain/cuenta-operadora.module';
import { ClockModule } from './infrastructure/clock/clock.module';
import { MetricsModule } from './infrastructure/metrics/metrics.module';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { AnclajeProcessor } from './modules/recibos/infrastructure/queue/anclaje.processor';
import { BarridoPendientesTask } from './modules/recibos/infrastructure/queue/barrido-pendientes.task';
import { RecibosModule } from './modules/recibos/recibos.module';
import {
  COLA_NOTIFICACIONES_PORT,
  type ColaNotificacionesPort,
} from './modules/notificaciones/application/ports/cola-notificaciones.port';
import { NOTIFICACIONES } from './modules/notificaciones/application/ports/notificaciones.port';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { NotificacionesProcessor } from './modules/notificaciones/infrastructure/queue/notificaciones.processor';
import { CONFIG_CORREO } from './modules/notificaciones/infrastructure/smtp/configuracion-correo';
import { NodemailerAdapter } from './modules/notificaciones/infrastructure/smtp/nodemailer.adapter';
import { DEDUPLICADOR_RECORDATORIOS } from './modules/polizas/application/ports/deduplicador-recordatorios.port';
import type { DeduplicadorRecordatoriosPort } from './modules/polizas/application/ports/deduplicador-recordatorios.port';
import { POLIZAS_REPOSITORY } from './modules/polizas/application/ports/polizas.repository.port';
import { EnviarRecordatoriosCuotasUseCase } from './modules/polizas/application/use-cases/enviar-recordatorios-cuotas.use-case';
import { MarcarCuotasVencidasUseCase } from './modules/polizas/application/use-cases/marcar-cuotas-vencidas.use-case';
import { MarcarPolizasVencidasUseCase } from './modules/polizas/application/use-cases/marcar-polizas-vencidas.use-case';
import { PrismaPolizasRepository } from './modules/polizas/infrastructure/persistence/prisma-polizas.repository';
import { RedisDeduplicadorRecordatoriosAdapter } from './modules/polizas/infrastructure/redis/redis-deduplicador-recordatorios.adapter';
import { RecordatorioCuotasTask } from './modules/polizas/infrastructure/schedule/recordatorio-cuotas.task';
import { VencimientoCuotasTask } from './modules/polizas/infrastructure/schedule/vencimiento-cuotas.task';
import { VencimientoPolizasTask } from './modules/polizas/infrastructure/schedule/vencimiento-polizas.task';
import { REGISTRO_TAREAS } from './modules/sistema/application/ports/registro-tareas.port';
import { RedisRegistroTareasAdapter } from './modules/sistema/infrastructure/redis/redis-registro-tareas.adapter';
import { TareasSistemaTask } from './modules/sistema/infrastructure/schedule/tareas-sistema.task';
import { TOKENS_TRANSVERSALES } from './shared-kernel/tokens';
import { configuracionCorreoDelEntorno, umbralSaldoOperadoraDelEntorno } from './config/env.schema';
import {
  SaldoOperadoraTask,
  UMBRAL_SALDO_OPERADORA,
} from './modules/recibos/infrastructure/blockchain/saldo-operadora.task';
import type { ClockPort } from './shared-kernel/clock.port';

/**
 * Módulo del worker: sin HTTP, con la cola BullMQ, las tareas programadas (barrido de
 * pendientes, vencimiento de cuotas y saldo de la operadora) y la cuenta operadora (firma custodial).
 */
@Module({
  imports: [
    AppConfigModule,
    opcionesLogger(),
    ScheduleModule.forRoot(),
    ClockModule,
    PrismaModule,
    RedisModule,
    QueueModule,
    BlockchainModule,
    CuentaOperadoraModule,
    MetricsModule.forRoot('oasis-worker'),
    RecibosModule,
    NotificacionesModule,
  ],
  providers: [
    // HT-12 (ADR-006 y ADR-023): solo el worker tiene SMTP y envía correos.
    { provide: CONFIG_CORREO, useFactory: () => configuracionCorreoDelEntorno() },
    { provide: NOTIFICACIONES, useClass: NodemailerAdapter },
    NotificacionesProcessor,
    AnclajeProcessor,
    BarridoPendientesTask,
    // HU-56: la última ejecución de cada tarea y las solicitudes manuales del panel.
    { provide: REGISTRO_TAREAS, useClass: RedisRegistroTareasAdapter },
    // Solo el caso de uso del vencimiento: el worker no expone los controladores de pólizas.
    { provide: POLIZAS_REPOSITORY, useClass: PrismaPolizasRepository },
    {
      provide: MarcarCuotasVencidasUseCase,
      inject: [POLIZAS_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaPolizasRepository, clock: ClockPort) =>
        new MarcarCuotasVencidasUseCase(repo, clock),
    },
    VencimientoCuotasTask,
    {
      provide: MarcarPolizasVencidasUseCase,
      inject: [POLIZAS_REPOSITORY, TOKENS_TRANSVERSALES.CLOCK],
      useFactory: (repo: PrismaPolizasRepository, clock: ClockPort) =>
        new MarcarPolizasVencidasUseCase(repo, clock),
    },
    VencimientoPolizasTask,
    { provide: UMBRAL_SALDO_OPERADORA, useFactory: () => umbralSaldoOperadoraDelEntorno() },
    SaldoOperadoraTask,
    // HU-40: recordatorios de cuotas y su resumen diario para los ADMIN.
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
    RecordatorioCuotasTask,
    TareasSistemaTask,
  ],
})
export class WorkerModule {}
