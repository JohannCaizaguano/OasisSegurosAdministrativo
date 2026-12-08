import { describe, expect, expectTypeOf, it } from 'vitest';

import { ENTIDADES_AUDITADAS, listarBitacoraQuerySchema } from '@oasis/shared';
import type { EntidadAuditada } from '@oasis/shared';

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';

describe('listarBitacoraQuerySchema por entidad (HU-26, D10)', () => {
  it('filtra por entidad, id de la entidad y acción', () => {
    const resultado = listarBitacoraQuerySchema.safeParse({
      entidad: 'Recibo',
      entidadId: ID,
      accion: 'REINTENTAR',
      pageSize: '1',
    });
    expect(resultado.success && resultado.data).toEqual({
      entidad: 'Recibo',
      entidadId: ID,
      accion: 'REINTENTAR',
      page: 1,
      pageSize: 1,
    });
  });

  it('rechaza un id de entidad vacío, en su campo', () => {
    const resultado = listarBitacoraQuerySchema.safeParse({ entidadId: '  ' });
    expect(resultado.error?.issues.map((issue) => issue.path)).toEqual([['entidadId']]);
  });

  it('sin los filtros nuevos queda igual y conserva la regla de fechas', () => {
    const resultado = listarBitacoraQuerySchema.safeParse({});
    expect(resultado.success && resultado.data).toEqual({ page: 1, pageSize: 20 });
    expect(
      listarBitacoraQuerySchema.safeParse({ desde: '2026-11-10', hasta: '2026-11-01' }).error
        ?.issues[0]?.path,
    ).toEqual(['hasta']);
  });
});

describe('entidad de sistema para tareas ejecutadas a mano (HU-56)', () => {
  it('TareaSistema es una entidad auditada válida y el tipo la acepta', () => {
    const entidad: EntidadAuditada = 'TareaSistema';
    expect(ENTIDADES_AUDITADAS).toContain(entidad);
    expectTypeOf(entidad).toEqualTypeOf<'TareaSistema'>();
  });

  it('el filtro de la bitácora acepta TareaSistema como entidad', () => {
    const resultado = listarBitacoraQuerySchema.safeParse({ entidad: 'TareaSistema' });
    expect(resultado.success && resultado.data.entidad).toBe('TareaSistema');
  });
});
