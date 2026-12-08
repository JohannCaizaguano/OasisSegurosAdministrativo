import { Module, type Provider } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PinoLogger } from 'nestjs-pino';

import { COLA_ANCLAJE_RECIBOS } from '../../infrastructure/queue/queue.constants';
import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import type { ClockPort } from '../../shared-kernel/clock.port';
import {
  COLA_NOTIFICACIONES_PORT,
  type ColaNotificacionesPort,
} from '../notificaciones/application/ports/cola-notificaciones.port';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { NodeCriptoAdapter } from './infrastructure/crypto/node-cripto.adapter';
import { ConfiguracionCadenaAdapter } from './infrastructure/blockchain/configuracion-cadena.adapter';
import { ViemRegistroRecibosAdapter } from './infrastructure/blockchain/viem-registro-recibos.adapter';
import { PrismaRecibosRepository } from './infrastructure/persistence/prisma-recibos.repository';
import { BullMqColaAnclajeAdapter } from './infrastructure/queue/bullmq-cola-anclaje.adapter';
import { RecibosController } from './presentation/http/recibos.controller';
import { VerificacionController } from './presentation/http/verificacion.controller';
import { MisRecibosController } from './presentation/http/mis-recibos.controller';
import { ObtenerReciboImprimibleUseCase } from './application/use-cases/obtener-recibo-imprimible.use-case';
import { COLA_ANCLAJE } from './application/ports/cola-anclaje.port';
import { CONFIG_CADENA } from './application/ports/configuracion-cadena.port';
import { CRIPTO } from './application/ports/cripto.port';
import { HASHER_RECIBOS } from './application/ports/hasher-recibos.port';
import { RECIBOS_REPOSITORY } from './application/ports/recibos.repository.port';
import { REGISTRO_RECIBOS } from './application/ports/registro-recibos.port';
import { ViemHasherRecibosAdapter } from './infrastructure/blockchain/viem-hasher-recibos.adapter';
import { AnclarReciboUseCase } from './application/use-cases/anclar-recibo.use-case';
import { AnularReciboEnCadenaUseCase } from './application/use-cases/anular-recibo-en-cadena.use-case';
import { AnularReciboUseCase } from './application/use-cases/anular-recibo.use-case';
import { EmitirReciboUseCase } from './application/use-cases/emitir-recibo.use-case';
import { ObtenerReciboUseCase } from './application/use-cases/obtener-recibo.use-case';
import { ListarRecibosUseCase } from './application/use-cases/listar-recibos.use-case';
import {
  ListarRecibosDeClienteUseCase,
  ObtenerReciboDeClienteUseCase,
} from './application/use-cases/recibos-del-cliente.use-cases';
import { ReencolarPendientesUseCase } from './application/use-cases/reencolar-pendientes.use-case';
import { ReenviarCorreoReciboUseCase } from './application/use-cases/reenviar-correo-recibo.use-case';
import { ReintentarReciboUseCase } from './application/use-cases/reintentar-recibo.use-case';
import { VerificarReciboUseCase } from './application/use-cases/verificar-recibo.use-case';
import { SALDO_OPERADORA } from './application/ports/saldo-operadora.port';
import { ObtenerSaldoOperadoraUseCase } from './application/use-cases/obtener-saldo-operadora.use-case';
import { RedisSaldoOperadoraAdapter } from './infrastructure/redis/redis-saldo-operadora.adapter';
import { OperadoraController } from './presentation/http/operadora.controller';

const casosDeUso: Provider[] = [
  {
    provide: EmitirReciboUseCase,
    inject: [CRIPTO, HASHER_RECIBOS, CONFIG_CADENA, TOKENS_TRANSVERSALES.CLOCK],
    useFactory: (
      cripto: NodeCriptoAdapter,
      hasher: ViemHasherRecibosAdapter,
      cadena: ConfiguracionCadenaAdapter,
      clock: ClockPort,
    ) => new EmitirReciboUseCase(cripto, hasher, cadena, clock),
  },
  {
    provide: ObtenerReciboUseCase,
    inject: [RECIBOS_REPOSITORY],
    useFactory: (repo: PrismaRecibosRepository) => new ObtenerReciboUseCase(repo),
  },
  {
    provide: ListarRecibosUseCase,
    inject: [RECIBOS_REPOSITORY],
    useFactory: (repo: PrismaRecibosRepository) => new ListarRecibosUseCase(repo),
  },
  {
    provide: ListarRecibosDeClienteUseCase,
    inject: [RECIBOS_REPOSITORY],
    useFactory: (repo: PrismaRecibosRepository) => new ListarRecibosDeClienteUseCase(repo),
  },
  {
    provide: ObtenerReciboDeClienteUseCase,
    inject: [RECIBOS_REPOSITORY],
    useFactory: (repo: PrismaRecibosRepository) => new ObtenerReciboDeClienteUseCase(repo),
  },
  {
    provide: ObtenerReciboImprimibleUseCase,
    inject: [RECIBOS_REPOSITORY, CONFIG_CADENA],
    useFactory: (repo: PrismaRecibosRepository, cadena: ConfiguracionCadenaAdapter) =>
      new ObtenerReciboImprimibleUseCase(repo, cadena),
  },
  {
    provide: VerificarReciboUseCase,
    inject: [
      RECIBOS_REPOSITORY,
      REGISTRO_RECIBOS,
      HASHER_RECIBOS,
      CONFIG_CADENA,
      TOKENS_TRANSVERSALES.CLOCK,
    ],
    useFactory: (
      repo: PrismaRecibosRepository,
      registro: ViemRegistroRecibosAdapter,
      hasher: ViemHasherRecibosAdapter,
      cadena: ConfiguracionCadenaAdapter,
      clock: ClockPort,
    ) => new VerificarReciboUseCase(repo, registro, hasher, cadena, clock),
  },
  {
    provide: AnularReciboUseCase,
    inject: [
      RECIBOS_REPOSITORY,
      COLA_ANCLAJE,
      HASHER_RECIBOS,
      TOKENS_TRANSVERSALES.CLOCK,
      PinoLogger,
    ],
    useFactory: (
      repo: PrismaRecibosRepository,
      cola: BullMqColaAnclajeAdapter,
      hasher: ViemHasherRecibosAdapter,
      clock: ClockPort,
      logger: PinoLogger,
    ) => new AnularReciboUseCase(repo, cola, hasher, clock, logger),
  },
  {
    provide: ReintentarReciboUseCase,
    inject: [RECIBOS_REPOSITORY, COLA_ANCLAJE],
    useFactory: (repo: PrismaRecibosRepository, cola: BullMqColaAnclajeAdapter) =>
      new ReintentarReciboUseCase(repo, cola),
  },
  {
    provide: ReenviarCorreoReciboUseCase,
    inject: [RECIBOS_REPOSITORY, COLA_NOTIFICACIONES_PORT],
    useFactory: (repo: PrismaRecibosRepository, colaNotificaciones: ColaNotificacionesPort) =>
      new ReenviarCorreoReciboUseCase(repo, colaNotificaciones),
  },
  {
    provide: AnclarReciboUseCase,
    inject: [RECIBOS_REPOSITORY, REGISTRO_RECIBOS, CONFIG_CADENA, TOKENS_TRANSVERSALES.CLOCK],
    useFactory: (
      repo: PrismaRecibosRepository,
      registro: ViemRegistroRecibosAdapter,
      cadena: ConfiguracionCadenaAdapter,
      clock: ClockPort,
    ) => new AnclarReciboUseCase(repo, registro, cadena, clock),
  },
  {
    provide: ReencolarPendientesUseCase,
    inject: [RECIBOS_REPOSITORY, COLA_ANCLAJE, TOKENS_TRANSVERSALES.CLOCK],
    useFactory: (repo: PrismaRecibosRepository, cola: BullMqColaAnclajeAdapter, clock: ClockPort) =>
      new ReencolarPendientesUseCase(repo, cola, clock),
  },
  {
    provide: AnularReciboEnCadenaUseCase,
    inject: [RECIBOS_REPOSITORY, REGISTRO_RECIBOS, CONFIG_CADENA],
    useFactory: (
      repo: PrismaRecibosRepository,
      registro: ViemRegistroRecibosAdapter,
      cadena: ConfiguracionCadenaAdapter,
    ) => new AnularReciboEnCadenaUseCase(repo, registro, cadena),
  },
  {
    provide: ObtenerSaldoOperadoraUseCase,
    inject: [SALDO_OPERADORA],
    useFactory: (saldos: RedisSaldoOperadoraAdapter) => new ObtenerSaldoOperadoraUseCase(saldos),
  },
];

@Module({
  imports: [BullModule.registerQueue({ name: COLA_ANCLAJE_RECIBOS }), NotificacionesModule],
  controllers: [
    RecibosController,
    VerificacionController,
    MisRecibosController,
    OperadoraController,
  ],
  providers: [
    { provide: CRIPTO, useClass: NodeCriptoAdapter },
    { provide: HASHER_RECIBOS, useClass: ViemHasherRecibosAdapter },
    { provide: CONFIG_CADENA, useClass: ConfiguracionCadenaAdapter },
    { provide: RECIBOS_REPOSITORY, useClass: PrismaRecibosRepository },
    { provide: REGISTRO_RECIBOS, useClass: ViemRegistroRecibosAdapter },
    { provide: COLA_ANCLAJE, useClass: BullMqColaAnclajeAdapter },
    { provide: SALDO_OPERADORA, useClass: RedisSaldoOperadoraAdapter },
    ...casosDeUso,
  ],
  exports: [
    RECIBOS_REPOSITORY,
    REGISTRO_RECIBOS,
    COLA_ANCLAJE,
    CONFIG_CADENA,
    SALDO_OPERADORA,
    EmitirReciboUseCase,
    AnclarReciboUseCase,
    ReencolarPendientesUseCase,
    AnularReciboEnCadenaUseCase,
    VerificarReciboUseCase,
  ],
})
export class RecibosModule {}
