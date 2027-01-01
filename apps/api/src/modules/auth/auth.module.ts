import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { TOKENS_TRANSVERSALES } from '../../shared-kernel/tokens';
import type { ClockPort } from '../../shared-kernel/clock.port';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { RegistrarAccionUseCase } from '../auditoria/application/use-cases/auditoria.use-cases';
import { COLA_NOTIFICACIONES_PORT } from '../notificaciones/application/ports/cola-notificaciones.port';
import type { ColaNotificacionesPort } from '../notificaciones/application/ports/cola-notificaciones.port';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { ACEPTACION_POLITICA_REPOSITORY } from './application/ports/aceptacion-politica.repository.port';
import { ALMACEN_DESAFIOS_TOTP } from './application/ports/almacen-desafios-totp.port';
import type { AlmacenDesafiosTotpPort } from './application/ports/almacen-desafios-totp.port';
import { ALMACEN_SESIONES } from './application/ports/almacen-sesiones.port';
import { EMISOR_TOKENS } from './application/ports/emisor-tokens.port';
import { HASHER } from './application/ports/hasher.port';
import { SERVICIO_TOTP } from './application/ports/servicio-totp.port';
import type { ServicioTotpPort } from './application/ports/servicio-totp.port';
import { TOKENS_RECUPERACION } from './application/ports/tokens-recuperacion.port';
import type { TokensRecuperacionPort } from './application/ports/tokens-recuperacion.port';
import { USUARIO_AUTH_REPOSITORY } from './application/ports/usuario-auth.repository.port';
import { AceptarPoliticaUseCase } from './application/use-cases/aceptar-politica.use-case';
import { ActualizarMiPerfilPersonalUseCase } from './application/use-cases/actualizar-mi-perfil-personal.use-case';
import { CerrarSesionUseCase } from './application/use-cases/cerrar-sesion.use-case';
import { CambiarContrasenaUseCase } from './application/use-cases/cambiar-contrasena.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { ObtenerSesionUseCase } from './application/use-cases/obtener-sesion.use-case';
import { RefrescarSesionUseCase } from './application/use-cases/refrescar-sesion.use-case';
import { RestablecerContrasenaUseCase } from './application/use-cases/restablecer-contrasena.use-case';
import {
  CerrarOtrasSesionesUseCase,
  CerrarSesionPorSidUseCase,
  ListarSesionesActivasUseCase,
} from './application/use-cases/sesiones.use-cases';
import { SolicitarRecuperacionUseCase } from './application/use-cases/solicitar-recuperacion.use-case';
import {
  ConfirmarTotpUseCase,
  DesactivarTotpUseCase,
  IniciarTotpUseCase,
  RegenerarCodigosTotpUseCase,
  VerificarTotpLoginUseCase,
} from './application/use-cases/totp.use-cases';
import { PrismaAceptacionPoliticaRepository } from './infrastructure/persistence/prisma-aceptacion-politica.repository';
import { PrismaTokensRecuperacionRepository } from './infrastructure/persistence/prisma-tokens-recuperacion.repository';
import { PrismaUsuarioAuthRepository } from './infrastructure/persistence/prisma-usuario-auth.repository';
import { Argon2HasherAdapter } from './infrastructure/security/argon2-hasher.adapter';
import { JwtEmisorAdapter } from './infrastructure/security/jwt-emisor.adapter';
import { JwtEstrategia } from './infrastructure/security/jwt.estrategia';
import { OtplibTotpAdapter } from './infrastructure/security/otplib-totp.adapter';
import { RedisAlmacenDesafiosTotpAdapter } from './infrastructure/security/redis-almacen-desafios-totp.adapter';
import { RedisAlmacenSesionesAdapter } from './infrastructure/security/redis-almacen-sesiones.adapter';
import { AuthController } from './presentation/http/auth.controller';
import { PoliticaController } from './presentation/http/politica.controller';

@Module({
  imports: [PassportModule, JwtModule.register({}), NotificacionesModule, AuditoriaModule],
  controllers: [AuthController, PoliticaController],
  providers: [
    { provide: USUARIO_AUTH_REPOSITORY, useClass: PrismaUsuarioAuthRepository },
    { provide: ACEPTACION_POLITICA_REPOSITORY, useClass: PrismaAceptacionPoliticaRepository },
    { provide: TOKENS_RECUPERACION, useClass: PrismaTokensRecuperacionRepository },
    { provide: HASHER, useClass: Argon2HasherAdapter },
    { provide: EMISOR_TOKENS, useClass: JwtEmisorAdapter },
    { provide: ALMACEN_SESIONES, useClass: RedisAlmacenSesionesAdapter },
    { provide: SERVICIO_TOTP, useClass: OtplibTotpAdapter },
    { provide: ALMACEN_DESAFIOS_TOTP, useClass: RedisAlmacenDesafiosTotpAdapter },
    JwtEstrategia,
    {
      provide: LoginUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        HASHER,
        EMISOR_TOKENS,
        ALMACEN_SESIONES,
        TOKENS_TRANSVERSALES.CLOCK,
        ALMACEN_DESAFIOS_TOTP,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        hasher: Argon2HasherAdapter,
        emisor: JwtEmisorAdapter,
        sesiones: RedisAlmacenSesionesAdapter,
        clock: ClockPort,
        desafiosTotp: AlmacenDesafiosTotpPort,
      ) => new LoginUseCase(usuarios, hasher, emisor, sesiones, clock, desafiosTotp),
    },
    {
      provide: RefrescarSesionUseCase,
      inject: [USUARIO_AUTH_REPOSITORY, EMISOR_TOKENS, ALMACEN_SESIONES],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        emisor: JwtEmisorAdapter,
        sesiones: RedisAlmacenSesionesAdapter,
      ) => new RefrescarSesionUseCase(usuarios, emisor, sesiones),
    },
    {
      provide: CerrarSesionUseCase,
      inject: [EMISOR_TOKENS, ALMACEN_SESIONES],
      useFactory: (emisor: JwtEmisorAdapter, sesiones: RedisAlmacenSesionesAdapter) =>
        new CerrarSesionUseCase(emisor, sesiones),
    },
    {
      provide: ObtenerSesionUseCase,
      inject: [USUARIO_AUTH_REPOSITORY],
      useFactory: (usuarios: PrismaUsuarioAuthRepository) => new ObtenerSesionUseCase(usuarios),
    },
    {
      provide: CambiarContrasenaUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        HASHER,
        ALMACEN_SESIONES,
        EMISOR_TOKENS,
        COLA_NOTIFICACIONES_PORT,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        hasher: Argon2HasherAdapter,
        sesiones: RedisAlmacenSesionesAdapter,
        emisor: JwtEmisorAdapter,
        cola: ColaNotificacionesPort,
        clock: ClockPort,
      ) => new CambiarContrasenaUseCase(usuarios, hasher, sesiones, emisor, cola, clock),
    },
    {
      provide: SolicitarRecuperacionUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        TOKENS_RECUPERACION,
        COLA_NOTIFICACIONES_PORT,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        tokens: TokensRecuperacionPort,
        cola: ColaNotificacionesPort,
        clock: ClockPort,
      ) => new SolicitarRecuperacionUseCase(usuarios, tokens, cola, clock),
    },
    {
      provide: RestablecerContrasenaUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        TOKENS_RECUPERACION,
        HASHER,
        ALMACEN_SESIONES,
        COLA_NOTIFICACIONES_PORT,
        RegistrarAccionUseCase,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        tokens: TokensRecuperacionPort,
        hasher: Argon2HasherAdapter,
        sesiones: RedisAlmacenSesionesAdapter,
        cola: ColaNotificacionesPort,
        auditoria: RegistrarAccionUseCase,
        clock: ClockPort,
      ) =>
        new RestablecerContrasenaUseCase(
          usuarios,
          tokens,
          hasher,
          sesiones,
          cola,
          auditoria,
          clock,
        ),
    },
    {
      provide: IniciarTotpUseCase,
      inject: [USUARIO_AUTH_REPOSITORY, SERVICIO_TOTP],
      useFactory: (usuarios: PrismaUsuarioAuthRepository, totp: ServicioTotpPort) =>
        new IniciarTotpUseCase(usuarios, totp),
    },
    {
      provide: ConfirmarTotpUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        SERVICIO_TOTP,
        HASHER,
        COLA_NOTIFICACIONES_PORT,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        totp: ServicioTotpPort,
        hasher: Argon2HasherAdapter,
        cola: ColaNotificacionesPort,
        clock: ClockPort,
      ) => new ConfirmarTotpUseCase(usuarios, totp, hasher, cola, clock),
    },
    {
      provide: DesactivarTotpUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        SERVICIO_TOTP,
        HASHER,
        COLA_NOTIFICACIONES_PORT,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        totp: ServicioTotpPort,
        hasher: Argon2HasherAdapter,
        cola: ColaNotificacionesPort,
        clock: ClockPort,
      ) => new DesactivarTotpUseCase(usuarios, totp, hasher, cola, clock),
    },
    {
      provide: RegenerarCodigosTotpUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        SERVICIO_TOTP,
        HASHER,
        COLA_NOTIFICACIONES_PORT,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        totp: ServicioTotpPort,
        hasher: Argon2HasherAdapter,
        cola: ColaNotificacionesPort,
        clock: ClockPort,
      ) => new RegenerarCodigosTotpUseCase(usuarios, totp, hasher, cola, clock),
    },
    {
      provide: VerificarTotpLoginUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        ALMACEN_DESAFIOS_TOTP,
        SERVICIO_TOTP,
        HASHER,
        EMISOR_TOKENS,
        ALMACEN_SESIONES,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        desafios: AlmacenDesafiosTotpPort,
        totp: ServicioTotpPort,
        hasher: Argon2HasherAdapter,
        emisor: JwtEmisorAdapter,
        sesiones: RedisAlmacenSesionesAdapter,
        clock: ClockPort,
      ) => new VerificarTotpLoginUseCase(usuarios, desafios, totp, hasher, emisor, sesiones, clock),
    },
    {
      provide: AceptarPoliticaUseCase,
      inject: [
        USUARIO_AUTH_REPOSITORY,
        ACEPTACION_POLITICA_REPOSITORY,
        ALMACEN_SESIONES,
        EMISOR_TOKENS,
        TOKENS_TRANSVERSALES.CLOCK,
      ],
      useFactory: (
        usuarios: PrismaUsuarioAuthRepository,
        aceptaciones: PrismaAceptacionPoliticaRepository,
        sesiones: RedisAlmacenSesionesAdapter,
        emisor: JwtEmisorAdapter,
        clock: ClockPort,
      ) => new AceptarPoliticaUseCase(usuarios, aceptaciones, sesiones, emisor, clock),
    },
    {
      provide: ActualizarMiPerfilPersonalUseCase,
      inject: [USUARIO_AUTH_REPOSITORY],
      useFactory: (usuarios: PrismaUsuarioAuthRepository) =>
        new ActualizarMiPerfilPersonalUseCase(usuarios),
    },
    {
      provide: ListarSesionesActivasUseCase,
      inject: [ALMACEN_SESIONES],
      useFactory: (sesiones: RedisAlmacenSesionesAdapter) =>
        new ListarSesionesActivasUseCase(sesiones),
    },
    {
      provide: CerrarOtrasSesionesUseCase,
      inject: [ALMACEN_SESIONES],
      useFactory: (sesiones: RedisAlmacenSesionesAdapter) =>
        new CerrarOtrasSesionesUseCase(sesiones),
    },
    {
      provide: CerrarSesionPorSidUseCase,
      inject: [ALMACEN_SESIONES],
      useFactory: (sesiones: RedisAlmacenSesionesAdapter) =>
        new CerrarSesionPorSidUseCase(sesiones),
    },
  ],
  exports: [HASHER, ALMACEN_SESIONES, USUARIO_AUTH_REPOSITORY],
})
export class AuthModule {}
