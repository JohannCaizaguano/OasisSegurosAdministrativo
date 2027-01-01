import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule, ThrottlerStorageService } from '@nestjs/throttler';
import Redis from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';

import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { CambioPendienteGuard } from './common/auth/cambio-pendiente.guard';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { PoliticaPendienteGuard } from './common/auth/politica-pendiente.guard';
import { RolesGuard } from './common/auth/roles.guard';
import { sinCache } from './common/middleware/sin-cache.middleware';
import { SeguridadModule } from './common/seguridad/seguridad.module';
import { AppConfig } from './config/app.config';
import { AppConfigModule } from './config/config.module';
import { BlockchainModule } from './infrastructure/blockchain/blockchain.module';
import { ClockModule } from './infrastructure/clock/clock.module';
import { HealthModule } from './infrastructure/health/health.module';
import { MetricsInterceptor } from './infrastructure/metrics/metrics.interceptor';
import { MetricsModule } from './infrastructure/metrics/metrics.module';

import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { REDIS_CLIENT, RedisModule } from './infrastructure/redis/redis.module';
import { AseguradorasModule } from './modules/aseguradoras/aseguradoras.module';
import { AuditoriaModule } from './modules/auditoria/auditoria.module';
import { AuthModule } from './modules/auth/auth.module';
import { BusquedaModule } from './modules/busqueda/busqueda.module';
import { ClientesModule } from './modules/clientes/clientes.module';
import { ImportacionesModule } from './modules/importaciones/importaciones.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { PagosModule } from './modules/pagos/pagos.module';
import { PolizasModule } from './modules/polizas/polizas.module';
import { RecibosModule } from './modules/recibos/recibos.module';
import { ReportesModule } from './modules/reportes/reportes.module';
import { SistemaModule } from './modules/sistema/sistema.module';
import { TitularesModule } from './modules/titulares/titulares.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';

/** Acepta un `x-request-id` entrante solo si es un UUID válido. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Rutas redactadas en los logs de pino (HT-07: incluye `req.body.token`). */
export const PINO_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'req.body.token',
] as const;

/**
 * Logger de pino en JSON con `requestId` por solicitud; `LOG_PRETTY=true`
 * (solo desarrollo) habilita la salida legible.
 */
export function opcionesLogger() {
  return LoggerModule.forRootAsync({
    imports: [AppConfigModule],
    inject: [AppConfig],
    useFactory: (config: AppConfig) => ({
      pinoHttp: {
        level: config.logLevel,
        genReqId: (req, res) => {
          const existente = req.headers['x-request-id'];
          const id =
            typeof existente === 'string' && UUID_RE.test(existente) ? existente : randomUUID();
          res.setHeader('x-request-id', id);
          return id;
        },
        redact: {
          paths: [...PINO_REDACT_PATHS],
          censor: '[REDACTADO]',
        },
        transport: config.logPretty
          ? {
              target: 'pino-pretty',
              options: { singleLine: true, colorize: true, translateTime: 'SYS:HH:MM:ss' },
            }
          : undefined,
      },
    }),
  });
}

@Module({
  imports: [
    AppConfigModule,
    opcionesLogger(),
    // Límite global por IP/min respaldado por Redis (HT-08, D6), configurable para las pruebas
    // de carga (`.env.example`); `forRootAsync` porque el decorador se evalúa antes de DI.
    ThrottlerModule.forRootAsync({
      imports: [AppConfigModule, RedisModule],
      inject: [AppConfig, REDIS_CLIENT],
      useFactory: (config: AppConfig, redis: Redis) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: config.throttle.global }],
        storage:
          redis instanceof Redis
            ? new ThrottlerStorageRedisService(redis)
            : new ThrottlerStorageService(),
        errorMessage: 'Demasiadas solicitudes. Espere un minuto e intente de nuevo.',
      }),
    }),
    ClockModule,
    PrismaModule,
    RedisModule,
    QueueModule,
    BlockchainModule,
    MetricsModule.forRoot('oasis-api'),
    SeguridadModule,
    HealthModule,
    AuthModule,
    UsuariosModule,
    ClientesModule,
    AseguradorasModule,
    PolizasModule,
    PagosModule,
    RecibosModule,
    NotificacionesModule,
    ReportesModule,
    AuditoriaModule,
    ImportacionesModule,
    TitularesModule,
    BusquedaModule,
    SistemaModule,
  ],
  providers: [
    // El orden importa: Throttler primero para que el límite aplique también a
    // las rutas no autenticadas (login, refresh y logout).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // D2 y D4: después de los roles, para que un 403 de permiso no dependa de estos claims.
    { provide: APP_GUARD, useClass: CambioPendienteGuard },
    { provide: APP_GUARD, useClass: PoliticaPendienteGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(sinCache).forRoutes('{*ruta}');
  }
}
