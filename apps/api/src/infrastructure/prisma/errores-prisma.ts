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
 * cuando una tabla tiene más de un único. Con `@prisma/adapter-pg` no llega `meta.target`: la
 * restricción viene en `meta.driverAdapterError.cause.constraint` (`fields` o `index`). Vacío si
 * el error no es P2002 o no informa el índice.
 */
export function conflictoUnicoEn(error: unknown): string[] {
  if (!esP2002(error)) {
    return [];
  }
  const meta = error.meta as
    | {
        target?: string[] | string;
        driverAdapterError?: { cause?: { constraint?: { fields?: string[]; index?: string } } };
      }
    | undefined;
  const destino =
    meta?.target ??
    meta?.driverAdapterError?.cause?.constraint?.fields ??
    meta?.driverAdapterError?.cause?.constraint?.index;
  if (typeof destino === 'string') {
    return [destino];
  }
  return destino ?? [];
}
