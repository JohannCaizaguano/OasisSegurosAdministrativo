import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Optional,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type {
  ActualizarMiPerfilPersonalInput,
  CambiarContrasenaInput,
  LoginInput,
  LoginResponse,
  SesionActiva,
  SesionActual,
  UsuarioSesion,
} from '@oasis/shared';
import {
  actualizarMiPerfilPersonalSchema,
  cambiarContrasenaSchema,
  loginSchema,
  ROLES,
} from '@oasis/shared';

import { NoAutorizadoError } from '../../../../shared-kernel/domain-error';
import { limitesThrottle } from '../../../../config/throttle';
import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import {
  PermitirConCambioPendiente,
  PermitirConPoliticaPendiente,
  Public,
  Roles,
  UsuarioActual,
  type UsuarioAutenticado,
} from '../../../../common/auth/decorators';
import { ZodBody, ZodValidationPipe } from '../../../../common/pipes/zod-validation.pipe';
import { truncarIp } from '../../../../common/seguridad/eventos-seguridad';
import { EventosSeguridadService } from '../../../../common/seguridad/eventos-seguridad.service';
import { ActualizarMiPerfilPersonalUseCase } from '../../application/use-cases/actualizar-mi-perfil-personal.use-case';
import { CerrarSesionUseCase } from '../../application/use-cases/cerrar-sesion.use-case';
import { CambiarContrasenaUseCase } from '../../application/use-cases/cambiar-contrasena.use-case';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { ObtenerSesionUseCase } from '../../application/use-cases/obtener-sesion.use-case';
import { RefrescarSesionUseCase } from '../../application/use-cases/refrescar-sesion.use-case';
import {
  CerrarOtrasSesionesUseCase,
  CerrarSesionPorSidUseCase,
  ListarSesionesActivasUseCase,
} from '../../application/use-cases/sesiones.use-cases';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import { escribirCookieRefresh, limpiarCookieRefresh, leerCookieRefresh } from './refresh-cookie';

function resumirDispositivo(userAgent?: string): string | null {
  const limpio = userAgent?.trim();
  if (!limpio) {
    return null;
  }
  return limpio.length > 80 ? `${limpio.slice(0, 77)}...` : limpio;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly login: LoginUseCase,
    private readonly refrescar: RefrescarSesionUseCase,
    private readonly cerrar: CerrarSesionUseCase,
    private readonly sesion: ObtenerSesionUseCase,
    private readonly cambiar: CambiarContrasenaUseCase,
    private readonly actualizarMiPerfilPersonal: ActualizarMiPerfilPersonalUseCase,
    private readonly listarSesionesActivas: ListarSesionesActivasUseCase,
    private readonly cerrarOtrasSesiones: CerrarOtrasSesionesUseCase,
    private readonly cerrarSesionPorSid: CerrarSesionPorSidUseCase,
    @Optional() private readonly eventosSeguridad?: EventosSeguridadService,
  ) {}

  @Public()
  @Throttle({ default: { limit: limitesThrottle().login, ttl: 60_000 } })
  @Post('login')
  @Auditar('INICIAR_SESION', 'Usuario')
  @HttpCode(200)
  @ApiOperation({ summary: 'Inicia sesión y entrega un access token + cookie de refresh' })
  async iniciarSesion(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Req() peticion: Request & { id?: string | number },
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<LoginResponse> {
    try {
      const { usuario, tokens } = await this.login.ejecutar(input.email, input.password, {
        ipRed: truncarIp(peticion.ip),
        dispositivo: resumirDispositivo(peticion.get('user-agent')),
      });
      escribirCookieRefresh(peticion, respuesta, tokens.refreshToken, tokens.familia.expiraEn);
      return { accessToken: tokens.accessToken, usuario: this.aSesion(usuario) };
    } catch (error: unknown) {
      if (error instanceof NoAutorizadoError) {
        this.eventosSeguridad?.registrar({
          tipo: 'LOGIN_FALLIDO',
          requestId: peticion.id ? String(peticion.id) : null,
          ruta: peticion.originalUrl ?? peticion.url,
          metodo: peticion.method,
          ip: peticion.ip,
        });
      }
      throw error;
    }
  }

  @Public()
  @Throttle({ default: { limit: limitesThrottle().refresh, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rota el refresh token y entrega un nuevo access token' })
  async refrescarSesion(
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<LoginResponse> {
    const token = leerCookieRefresh(peticion);
    if (!token) {
      throw new NoAutorizadoError('No hay sesión activa');
    }
    const { usuario, tokens } = await this.refrescar.ejecutar(token);
    escribirCookieRefresh(peticion, respuesta, tokens.refreshToken, tokens.familia.expiraEn);
    return { accessToken: tokens.accessToken, usuario: this.aSesion(usuario) };
  }

  @Public()
  @Throttle({ default: { limit: limitesThrottle().refresh, ttl: 60_000 } })
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cierra la sesión y revoca el refresh token' })
  async cerrarSesion(
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    await this.cerrar.ejecutar(leerCookieRefresh(peticion));
    limpiarCookieRefresh(peticion, respuesta);
  }

  @Roles(...ROLES)
  @PermitirConCambioPendiente()
  @PermitirConPoliticaPendiente()
  @Get('me')
  @ApiOperation({
    summary: 'Devuelve el usuario autenticado y sus avisos de contraseña y política',
  })
  async obtenerSesion(@UsuarioActual() usuario: UsuarioAutenticado): Promise<SesionActual> {
    return this.sesion.ejecutar(usuario.id);
  }

  @Roles(...ROLES)
  @PermitirConCambioPendiente()
  @PermitirConPoliticaPendiente()
  @Throttle({ default: { limit: limitesThrottle().login, ttl: 60_000 } })
  @Post('cambiar-contrasena')
  @Auditar('MODIFICAR', 'Usuario')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cambia la contraseña y entrega tokens nuevos (cierra las demás sesiones)',
  })
  async cambiarContrasena(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(cambiarContrasenaSchema)) input: CambiarContrasenaInput,
    @Req() peticion: Request & { id?: string | number },
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<LoginResponse> {
    const { usuario: actualizado, tokens } = await this.cambiar.ejecutar(
      usuario.id,
      usuario.sid,
      input.actual,
      input.nueva,
    );
    this.eventosSeguridad?.registrar({
      tipo: 'CAMBIO_CONTRASENA',
      requestId: peticion.id ? String(peticion.id) : null,
      ruta: peticion.originalUrl ?? peticion.url,
      metodo: peticion.method,
      usuarioId: usuario.id,
      ip: peticion.ip,
    });
    escribirCookieRefresh(peticion, respuesta, tokens.refreshToken, tokens.familia.expiraEn);
    return { accessToken: tokens.accessToken, usuario: this.aSesion(actualizado) };
  }

  @Roles('ADMIN', 'OPERADOR')
  @Patch('mi-perfil')
  @Auditar('MODIFICAR', 'Usuario')
  @ApiOperation({ summary: 'Actualiza el nombre y cargo propios del personal autenticado' })
  async actualizarMiPerfil(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodBody(actualizarMiPerfilPersonalSchema) datos: ActualizarMiPerfilPersonalInput,
  ): Promise<SesionActual> {
    return this.actualizarMiPerfilPersonal.ejecutar(usuario.id, datos);
  }

  @Roles(...ROLES)
  @Get('sesiones')
  @ApiOperation({ summary: 'Lista las sesiones activas del usuario autenticado' })
  async listarSesiones(@UsuarioActual() usuario: UsuarioAutenticado): Promise<SesionActiva[]> {
    return this.listarSesionesActivas.ejecutar(usuario.id, usuario.sid);
  }

  @Roles(...ROLES)
  @Delete('sesiones/otras')
  @Auditar('DESACTIVAR', 'Usuario')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cierra todas las demás sesiones activas del usuario autenticado' })
  async revocarOtrasSesiones(@UsuarioActual() usuario: UsuarioAutenticado): Promise<void> {
    await this.cerrarOtrasSesiones.ejecutar(usuario.id, usuario.sid);
  }

  @Roles(...ROLES)
  @Delete('sesiones/:sid')
  @Auditar('DESACTIVAR', 'Usuario')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cierra una sesión específica del usuario autenticado' })
  async revocarSesion(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Param('sid') sid: string,
  ): Promise<void> {
    await this.cerrarSesionPorSid.ejecutar(usuario.id, sid);
  }

  private aSesion(usuario: UsuarioCredenciales): UsuarioSesion {
    return {
      id: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
      nombre: usuario.nombre,
      cargo: usuario.cargo,
      clienteId: usuario.clienteId,
    };
  }
}
