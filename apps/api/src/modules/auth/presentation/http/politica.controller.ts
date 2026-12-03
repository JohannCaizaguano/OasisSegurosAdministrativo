import { Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AceptarPoliticaInput, LoginResponse, UsuarioSesion } from '@oasis/shared';
import { aceptarPoliticaSchema, ROLES } from '@oasis/shared';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import {
  PermitirConPoliticaPendiente,
  Roles,
  UsuarioActual,
  type UsuarioAutenticado,
} from '../../../../common/auth/decorators';
import { ZodBody } from '../../../../common/pipes/zod-validation.pipe';
import { AceptarPoliticaUseCase } from '../../application/use-cases/aceptar-politica.use-case';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import { escribirCookieRefresh } from './refresh-cookie';

/** HU-33 (D4): aceptación de la política de tratamiento de datos. */
@ApiTags('politica')
@Controller('politica')
export class PoliticaController {
  constructor(private readonly aceptarPolitica: AceptarPoliticaUseCase) {}

  @Roles(...ROLES)
  @PermitirConPoliticaPendiente()
  @Post('aceptar')
  @Auditar('ACEPTAR', 'Politica')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Registra la aceptación de la política vigente y entrega tokens nuevos',
  })
  async aceptar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodBody(aceptarPoliticaSchema) input: AceptarPoliticaInput,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<LoginResponse> {
    const { usuario: actualizado, tokens } = await this.aceptarPolitica.ejecutar(
      usuario.id,
      usuario.sid,
      input.version,
      peticion.ip ?? null,
    );
    escribirCookieRefresh(peticion, respuesta, tokens.refreshToken, tokens.familia.expiraEn);
    return { accessToken: tokens.accessToken, usuario: this.aSesion(actualizado) };
  }

  private aSesion(usuario: UsuarioCredenciales): UsuarioSesion {
    return {
      id: usuario.id,
      email: usuario.email,
      rol: usuario.rol,
      nombre: usuario.nombre,
      clienteId: usuario.clienteId,
    };
  }
}
