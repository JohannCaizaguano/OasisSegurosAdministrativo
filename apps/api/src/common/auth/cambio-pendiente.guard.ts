import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ProhibidoError } from '../../shared-kernel/domain-error';
import {
  IS_PUBLIC_KEY,
  PERMITIR_CAMBIO_PENDIENTE_KEY,
  type UsuarioAutenticado,
} from './decorators';

/**
 * D2: con una contraseña temporal pendiente solo se puede cambiar la contraseña, cerrar sesión,
 * refrescar o consultar `/auth/me`. Se declara después de `RolesGuard` en `AppModule`.
 */
@Injectable()
export class CambioPendienteGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const destino = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, destino) ||
      this.reflector.getAllAndOverride<boolean>(PERMITIR_CAMBIO_PENDIENTE_KEY, destino)
    ) {
      return true;
    }
    const usuario = context.switchToHttp().getRequest<{ user?: UsuarioAutenticado }>().user;
    if (usuario?.debeCambiarContrasena) {
      throw new ProhibidoError('Debe cambiar la contraseña temporal antes de continuar', {
        motivo: 'CAMBIO_CONTRASENA_REQUERIDO',
      });
    }
    return true;
  }
}
