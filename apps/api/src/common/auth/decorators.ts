import { ExecutionContext, SetMetadata, createParamDecorator } from '@nestjs/common';

import type { Rol } from '@oasis/shared';

export const IS_PUBLIC_KEY = 'esPublico';
export const ROLES_KEY = 'rolesRequeridos';
export const PERMITIR_CAMBIO_PENDIENTE_KEY = 'permitirCambioPendiente';
export const PERMITIR_POLITICA_PENDIENTE_KEY = 'permitirPoliticaPendiente';

/** Marca un endpoint como público (sin JWT). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restringe el endpoint a los roles indicados. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);

/** D2: el endpoint sigue disponible con una contraseña temporal pendiente de cambio. */
export const PermitirConCambioPendiente = () => SetMetadata(PERMITIR_CAMBIO_PENDIENTE_KEY, true);

/** D4: el endpoint sigue disponible con la política de datos pendiente de aceptar. */
export const PermitirConPoliticaPendiente = () =>
  SetMetadata(PERMITIR_POLITICA_PENDIENTE_KEY, true);

export interface UsuarioAutenticado {
  id: string;
  email: string;
  rol: Rol;
  clienteId?: string | null;
  sid: string;
  /** D2: debe cambiar la contraseña temporal antes de usar el sistema. */
  debeCambiarContrasena: boolean;
  /** D4: debe aceptar la política de datos vigente antes de usar el sistema. */
  politicaPendiente: boolean;
}

/** Inyecta el usuario autenticado (resultado de la estrategia JWT). */
export const UsuarioActual = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioAutenticado => {
    const request = ctx.switchToHttp().getRequest<{ user: UsuarioAutenticado }>();
    return request.user;
  },
);
