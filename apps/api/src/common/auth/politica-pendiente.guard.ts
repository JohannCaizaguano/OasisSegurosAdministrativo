import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ProhibidoError } from '../../shared-kernel/domain-error';
import {
  IS_PUBLIC_KEY,
  PERMITIR_POLITICA_PENDIENTE_KEY,
  type UsuarioAutenticado,
} from './decorators';

/**
 * D4: el CLIENTE con la política vigente sin aceptar solo puede autenticarse y aceptarla. Se
 * declara después de `RolesGuard` en `AppModule`.
 */
@Injectable()
export class PoliticaPendienteGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const destino = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, destino) ||
      this.reflector.getAllAndOverride<boolean>(PERMITIR_POLITICA_PENDIENTE_KEY, destino)
    ) {
      return true;
    }
    const usuario = context.switchToHttp().getRequest<{ user?: UsuarioAutenticado }>().user;
    if (usuario?.politicaPendiente) {
      throw new ProhibidoError('Debe aceptar la política de tratamiento de datos', {
        motivo: 'POLITICA_PENDIENTE',
      });
    }
    return true;
  }
}
