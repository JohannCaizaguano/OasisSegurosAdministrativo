import { Prisma } from '../../generated/prisma/client';

import { conflictoUnicoEn, esConflictoUnico } from './errores-prisma';

function errorPrisma(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError('fallo', { code, clientVersion: 'test', meta });
}

const conRestriccion = (constraint: unknown) => ({ driverAdapterError: { cause: { constraint } } });

describe('esConflictoUnico', () => {
  it('reconoce el P2002 de un índice único', () => {
    expect(esConflictoUnico(errorPrisma('P2002'))).toBe(true);
  });

  it('no confunde otros errores de Prisma ni errores genéricos', () => {
    expect(esConflictoUnico(errorPrisma('P2025'))).toBe(false);
    expect(esConflictoUnico(new Error('P2002'))).toBe(false);
  });
});

describe('conflictoUnicoEn', () => {
  it('lee meta.target del motor clásico', () => {
    expect(conflictoUnicoEn(errorPrisma('P2002', { target: ['cliente_id'] }))).toEqual([
      'cliente_id',
    ]);
    expect(conflictoUnicoEn(errorPrisma('P2002', { target: 'uq_usuario_email' }))).toEqual([
      'uq_usuario_email',
    ]);
  });

  it('lee los campos que informa @prisma/adapter-pg', () => {
    const error = errorPrisma('P2002', conRestriccion({ fields: ['cliente_id'] }));
    expect(conflictoUnicoEn(error)).toEqual(['cliente_id']);
  });

  it('lee el índice que informa @prisma/adapter-pg', () => {
    const error = errorPrisma('P2002', conRestriccion({ index: 'uq_usuario_cliente_id' }));
    expect(conflictoUnicoEn(error)).toEqual(['uq_usuario_cliente_id']);
  });

  it('devuelve vacío sin metadatos o si no es P2002', () => {
    expect(conflictoUnicoEn(errorPrisma('P2002'))).toEqual([]);
    expect(conflictoUnicoEn(errorPrisma('P2002', conRestriccion(undefined)))).toEqual([]);
    expect(conflictoUnicoEn(errorPrisma('P2025'))).toEqual([]);
  });
});
