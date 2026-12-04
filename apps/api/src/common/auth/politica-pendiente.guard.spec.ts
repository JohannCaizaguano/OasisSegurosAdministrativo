import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { IS_PUBLIC_KEY, PERMITIR_POLITICA_PENDIENTE_KEY } from './decorators';
import { PoliticaPendienteGuard } from './politica-pendiente.guard';

function contexto(handler: () => void, politicaPendiente: boolean | undefined): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => class Controlador {},
    switchToHttp: () => ({
      getRequest: () => ({
        user: politicaPendiente === undefined ? undefined : { politicaPendiente },
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('PoliticaPendienteGuard (D4)', () => {
  const guard = new PoliticaPendienteGuard(new Reflector());

  it('deja pasar con la política vigente aceptada', () => {
    expect(guard.canActivate(contexto(() => undefined, false))).toBe(true);
  });

  it('responde 403 POLITICA_PENDIENTE con la política sin aceptar', () => {
    expect(() => guard.canActivate(contexto(() => undefined, true))).toThrow(
      expect.objectContaining({ codigo: 'PROHIBIDO', detalles: { motivo: 'POLITICA_PENDIENTE' } }),
    );
  });

  it('permite las rutas declaradas con @PermitirConPoliticaPendiente', () => {
    const permitida = () => undefined;
    Reflect.defineMetadata(PERMITIR_POLITICA_PENDIENTE_KEY, true, permitida);

    expect(guard.canActivate(contexto(permitida, true))).toBe(true);
  });

  it('permite las rutas públicas', () => {
    const publica = () => undefined;
    Reflect.defineMetadata(IS_PUBLIC_KEY, true, publica);

    expect(guard.canActivate(contexto(publica, true))).toBe(true);
  });
});
