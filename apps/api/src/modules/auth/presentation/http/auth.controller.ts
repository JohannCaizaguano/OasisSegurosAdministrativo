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
  ConfirmarTotpInput,
  DesactivarTotpInput,
  LoginInput,
  LoginResponse,
  RegenerarCodigosTotpInput,
  RestablecerContrasenaInput,
  SesionActiva,
  SesionActual,
  SolicitarRecuperacionInput,
  UsuarioSesion,
  VerificarTotpLoginInput,
} from '@oasis/shared';
import {
  actualizarMiPerfilPersonalSchema,
  cambiarContrasenaSchema,
  confirmarTotpSchema,
  desactivarTotpSchema,
  loginSchema,
  regenerarCodigosTotpSchema,
  restablecerContrasenaSchema,
  ROLES,
  solicitarRecuperacionSchema,
  verificarTotpLoginSchema,
} from '@oasis/shared';

import { NoAutorizadoError } from '../../../../shared-kernel/domain-error';
import { LIMITE_RECUPERAR, LIMITE_RESTABLECER, limitesThrottle } from '../../../../config/throttle';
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
import { RestablecerContrasenaUseCase } from '../../application/use-cases/restablecer-contrasena.use-case';
import {
  CerrarOtrasSesionesUseCase,
  CerrarSesionPorSidUseCase,
  ListarSesionesActivasUseCase,
} from '../../application/use-cases/sesiones.use-cases';
import { SolicitarRecuperacionUseCase } from '../../application/use-cases/solicitar-recuperacion.use-case';
import {
  ConfirmarTotpUseCase,
  DesactivarTotpUseCase,
  IniciarTotpUseCase,
  RegenerarCodigosTotpUseCase,
  VerificarTotpLoginUseCase,
} from '../../application/use-cases/totp.use-cases';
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
    private readonly solicitarRecuperacionUseCase: SolicitarRecuperacionUseCase,
    private readonly restablecerContrasenaUseCase: RestablecerContrasenaUseCase,
    private readonly iniciarTotpUseCase: IniciarTotpUseCase,
    private readonly confirmarTotpUseCase: ConfirmarTotpUseCase,
    private readonly desactivarTotpUseCase: DesactivarTotpUseCase,
    private readonly regenerarCodigosTotpUseCase: RegenerarCodigosTotpUseCase,
    private readonly verificarTotpLoginUseCase: VerificarTotpLoginUseCase,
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
  ): Promise<LoginResponse | { requiereTotp: true; desafioTotp: string }> {
    try {
      const resultado = await this.login.ejecutar(input.email, input.password, {
        ipRed: truncarIp(peticion.ip),
        dispositivo: resumirDispositivo(peticion.get('user-agent')),
      });
      if (resultado.requiereTotp) {
        return { requiereTotp: true, desafioTotp: resultado.desafioTotp };
      }
      const { usuario, tokens } = resultado;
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
  @Throttle({ default: LIMITE_RECUPERAR })
  @Post('recuperar')
  @HttpCode(202)
  @ApiOperation({ summary: 'Solicita un enlace de recuperación de contraseña por correo (HU-31)' })
  async solicitarRecuperacion(
    @ZodBody(solicitarRecuperacionSchema) input: SolicitarRecuperacionInput,
  ): Promise<{ mensaje: string }> {
    return this.solicitarRecuperacionUseCase.ejecutar(input.email);
  }

  @Public()
  @Throttle({ default: LIMITE_RESTABLECER })
  @Post('restablecer')
  @HttpCode(200)
  @ApiOperation({ summary: 'Restablece la contraseña usando un token de recuperación (HU-31)' })
  async restablecerContrasena(
    @ZodBody(restablecerContrasenaSchema) input: RestablecerContrasenaInput,
    @Req() peticion: Request & { id?: string | number },
  ): Promise<{ mensaje: string }> {
    return this.restablecerContrasenaUseCase.ejecutar(
      input.token,
      input.nuevaContrasena,
      peticion.ip ?? null,
      peticion.id ? String(peticion.id) : null,
    );
  }

  @Roles('ADMIN')
  @Post('totp/iniciar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Genera un secreto TOTP pendiente de confirmación para ADMIN (HU-52)' })
  async iniciarTotp(
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<{ secreto: string; otpauthUrl: string }> {
    return this.iniciarTotpUseCase.ejecutar(usuario.id);
  }

  @Roles('ADMIN')
  @Post('totp/confirmar')
  @Auditar('ACTIVAR_TOTP', 'Usuario')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirma el código TOTP, activa 2FA y entrega códigos de recuperación',
  })
  async confirmarTotp(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodBody(confirmarTotpSchema) input: ConfirmarTotpInput,
  ): Promise<{ codigosRecuperacion: string[] }> {
    return this.confirmarTotpUseCase.ejecutar(usuario.id, input.codigo);
  }

  @Roles('ADMIN')
  @Post('totp/desactivar')
  @Auditar('DESACTIVAR_TOTP', 'Usuario')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva el segundo factor TOTP de una cuenta ADMIN (HU-52)' })
  async desactivarTotp(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodBody(desactivarTotpSchema) input: DesactivarTotpInput,
  ): Promise<{ totpActivo: false }> {
    await this.desactivarTotpUseCase.ejecutar(usuario.id, input.contrasenaActual, input.codigo);
    return { totpActivo: false };
  }

  @Roles('ADMIN')
  @Post('totp/regenerar-codigos')
  @Auditar('REGENERAR_CODIGOS_TOTP', 'Usuario')
  @HttpCode(200)
  @ApiOperation({ summary: 'Regenera los 8 códigos de recuperación TOTP de un ADMIN (HU-52)' })
  async regenerarCodigosTotp(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodBody(regenerarCodigosTotpSchema) input: RegenerarCodigosTotpInput,
  ): Promise<{ codigosRecuperacion: string[] }> {
    return this.regenerarCodigosTotpUseCase.ejecutar(
      usuario.id,
      input.contrasenaActual,
      input.codigo,
    );
  }

  @Public()
  @Throttle({ default: { limit: limitesThrottle().login, ttl: 60_000 } })
  @Post('totp/verificar-login')
  @Auditar('INICIAR_SESION', 'Usuario')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Completa el inicio de sesión de un ADMIN con código TOTP o recuperación',
  })
  async verificarTotpLogin(
    @ZodBody(verificarTotpLoginSchema) input: VerificarTotpLoginInput,
    @Req() peticion: Request & { id?: string | number },
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<LoginResponse> {
    try {
      const { usuario, tokens } = await this.verificarTotpLoginUseCase.ejecutar(
        input.desafioTotp,
        input.codigo,
        {
          ipRed: truncarIp(peticion.ip),
          dispositivo: resumirDispositivo(peticion.get('user-agent')),
        },
      );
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
      totpActivo: usuario.totpActivo,
    };
  }
}
