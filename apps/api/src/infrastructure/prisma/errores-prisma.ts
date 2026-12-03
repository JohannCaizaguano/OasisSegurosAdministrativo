import { Prisma } from '../../generated/prisma/client';

function esP2002(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Traduce el P2002 de Prisma (índice único) al ConflictoError de dominio (D10). */
export function esConflictoUnico(error: unknown): boolean {
  return esP2002(error);
}

/**
 * Campos o restricciones del índice único que falló (`P2002`), para elegir el motivo del conflicto
 * cuando una tabla tiene más de un único. Vacío si el error no es P2002.
 */
export function conflictoUnicoEn(error: unknown): string[] {
  if (!esP2002(error)) {
    return [];
  }
  const destino = (error.meta as { target?: string[] | string } | undefined)?.target;
  if (typeof destino === 'string') {
    return [destino];
  }
  return destino ?? [];
}
