import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaIndicadoresRepository } from './prisma-indicadores.repository';

const MESES = Array.from({ length: 12 }, (_, i) => ({
  mes: `2026-${String(i + 1).padStart(2, '0')}`,
  monto: '0.00',
  pagos: 0,
}));

describe('PrismaIndicadoresRepository.indicadoresPersonal (HU-67)', () => {
  it('incluye polizasPorVencer30Dias consultando fecha_fin BETWEEN hoy y hoy + 30', async () => {
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce([{ total: 0, monto: '0.00' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(MESES)
      .mockResolvedValueOnce([
        {
          esperadoMes: '0.00',
          cubiertoMes: '0.00',
          alDia: '0.00',
          porVencer: '0.00',
          vencida: '0.00',
          cuotasPorVencer: 0,
          cuotasVencidas: 0,
        },
      ])
      .mockResolvedValueOnce([
        {
          vigentes: 10,
          enMora: 1,
          primaVigente: '5000.00',
          clientesActivos: 6,
          porVencer30Dias: 3,
        },
      ])
      .mockResolvedValueOnce([{ anclados: 0, enProceso: 0, fallidos: 0 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const repo = new PrismaIndicadoresRepository({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    const resultado = await repo.indicadoresPersonal('2026-12-06');

    expect(resultado.polizasPorVencer30Dias).toBe(3);
    expect(resultado.polizas).toEqual({
      vigentes: 10,
      enMora: 1,
      primaVigente: '5000.00',
      clientesActivos: 6,
    });
    const [sqlPolizas] = queryRaw.mock.calls[4] as [TemplateStringsArray];
    expect(sqlPolizas.join('?')).toMatch(/fecha_fin" BETWEEN .* \+ 30/);
  });
});
