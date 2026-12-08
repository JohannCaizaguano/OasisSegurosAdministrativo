import { Module } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { HASHER } from '../auth/application/ports/hasher.port';
import type { HasherPort } from '../auth/application/ports/hasher.port';
import { ALMACEN_SESIONES } from '../auth/application/ports/almacen-sesiones.port';
import type { AlmacenSesionesPort } from '../auth/application/ports/almacen-sesiones.port';
import { AuthModule } from '../auth/auth.module';
import { COLA_NOTIFICACIONES_PORT } from '../notificaciones/application/ports/cola-notificaciones.port';
import type { ColaNotificacionesPort } from '../notificaciones/application/ports/cola-notificaciones.port';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { GENERADOR_CONTRASENA } from '../usuarios/application/ports/generador-contrasena.port';
import type { GeneradorContrasenaPort } from '../usuarios/application/ports/generador-contrasena.port';
import { USUARIOS_REPOSITORY } from '../usuarios/application/ports/usuarios.repository.port';
import { PrismaUsuariosRepository } from '../usuarios/infrastructure/persistence/prisma-usuarios.repository';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { CLIENTES_REPOSITORY } from './application/ports/clientes.repository.port';
import {
  ActualizarClienteUseCase,
  ActualizarMiContactoClienteUseCase,
  CambiarActivoClienteUseCase,
  CrearClienteUseCase,
  CrearNotaClienteUseCase,
  ListarClientesUseCase,
  ListarNotasClienteUseCase,
  ObtenerClienteUseCase,
  ObtenerMiPerfilClienteUseCase,
} from './application/use-cases/clientes.use-cases';
import { CrearCuentaClienteUseCase } from './application/use-cases/crear-cuenta-cliente.use-case';
import { PrismaClientesRepository } from './infrastructure/persistence/prisma-clientes.repository';
import {
  ClientesController,
  MiPerfilClienteController,
} from './presentation/http/clientes.controller';

@Module({
  // HU-05 reutiliza el generador de contraseñas de HU-04, el hash y la cola de correo (D1 y D14).
  imports: [AuthModule, UsuariosModule, NotificacionesModule],
  controllers: [ClientesController, MiPerfilClienteController],
  providers: [
    { provide: CLIENTES_REPOSITORY, useClass: PrismaClientesRepository },
    {
      provide: CrearClienteUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new CrearClienteUseCase(repo),
    },
    {
      provide: ListarClientesUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new ListarClientesUseCase(repo),
    },
    {
      provide: ObtenerClienteUseCase,
      inject: [CLIENTES_REPOSITORY, USUARIOS_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository, usuarios: PrismaUsuariosRepository) =>
        new ObtenerClienteUseCase(repo, usuarios),
    },
    {
      provide: ActualizarClienteUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new ActualizarClienteUseCase(repo),
    },
    {
      provide: CambiarActivoClienteUseCase,
      inject: [CLIENTES_REPOSITORY, USUARIOS_REPOSITORY, ALMACEN_SESIONES],
      useFactory: (
        repo: PrismaClientesRepository,
        usuarios: PrismaUsuariosRepository,
        sesiones: AlmacenSesionesPort,
      ) => new CambiarActivoClienteUseCase(repo, usuarios, sesiones),
    },
    {
      provide: CrearCuentaClienteUseCase,
      inject: [
        CLIENTES_REPOSITORY,
        USUARIOS_REPOSITORY,
        GENERADOR_CONTRASENA,
        HASHER,
        COLA_NOTIFICACIONES_PORT,
        PinoLogger,
      ],
      useFactory: (
        clientes: PrismaClientesRepository,
        usuarios: PrismaUsuariosRepository,
        generador: GeneradorContrasenaPort,
        hasher: HasherPort,
        cola: ColaNotificacionesPort,
        logger: PinoLogger,
      ) => new CrearCuentaClienteUseCase(clientes, usuarios, generador, hasher, cola, logger),
    },
    {
      provide: ListarNotasClienteUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new ListarNotasClienteUseCase(repo),
    },
    {
      provide: CrearNotaClienteUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new CrearNotaClienteUseCase(repo),
    },
    {
      provide: ObtenerMiPerfilClienteUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new ObtenerMiPerfilClienteUseCase(repo),
    },
    {
      provide: ActualizarMiContactoClienteUseCase,
      inject: [CLIENTES_REPOSITORY],
      useFactory: (repo: PrismaClientesRepository) => new ActualizarMiContactoClienteUseCase(repo),
    },
  ],
  exports: [CLIENTES_REPOSITORY],
})
export class ClientesModule {}
