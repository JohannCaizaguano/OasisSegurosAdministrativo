import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { CambioPendienteGuard } from './cambio-pendiente.guard';
import { IS_PUBLIC_KEY, PERMITIR_CAMBIO_PENDIENTE_KEY } from './decorators';

function contexto(
  handler: () => void,
  debeCambiarContrasena: boolean | undefined,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => class Controlador {},
    switchToHttp: () => ({
      getRequest: () => ({
        user: debeCambiarContrasena === undefined ? undefined : { debeCambiarContrasena },
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('CambioPendienteGuard (D2)', () => {
  const guard = new CambioPendienteGuard(new Reflector());

  it('deja pasar sin contraseña temporal pendiente', () => {
    expect(guard.canActivate(contexto(() => undefined, false))).toBe(true);
  });

  it('responde 403 CAMBIO_CONTRASENA_REQUERIDO con la contraseña temporal pendiente', () => {
    expect(() => guard.canActivate(contexto(() => undefined, true))).toThrow(
      expect.objectContaining({
        codigo: 'PROHIBIDO',
        detalles: { motivo: 'CAMBIO_CONTRASENA_REQUERIDO' },
      }),
    );
  });

  it('permite las rutas declaradas con @PermitirConCambioPendiente', () => {
    const permitida = () => undefined;
    Reflect.defineMetadata(PERMITIR_CAMBIO_PENDIENTE_KEY, true, permitida);

    expect(guard.canActivate(contexto(permitida, true))).toBe(true);
  });

  it('permite las rutas públicas', () => {
    const publica = () => undefined;
    Reflect.defineMetadata(IS_PUBLIC_KEY, true, publica);

    expect(guard.canActivate(contexto(publica, true))).toBe(true);
  });
});
