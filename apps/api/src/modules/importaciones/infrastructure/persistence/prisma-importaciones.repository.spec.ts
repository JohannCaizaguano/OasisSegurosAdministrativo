import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { PolizaAImportar } from '../../domain/importacion';
import { PrismaImportacionesRepository } from './prisma-importaciones.repository';

const RELOJ: ClockPort = { ahora: () => new Date('2026-12-06T15:00:00.000Z') };

function polizaFila(fila: number): PolizaAImportar {
  return {
    fila,
    clienteId: '22222222-2222-2222-2222-222222222222',
    aseguradoraId: '33333333-3333-3333-3333-333333333333',
    ramoId: '44444444-4444-4444-4444-444444444444',
    primaTotal: '1200.00',
    fechaInicio: '2026-01-01',
    fechaFin: '2026-12-31',
    numeroCuotas: 1,
  };
}

describe('PrismaImportacionesRepository.insertarPolizas (HU-65 + HU-34)', () => {
  it('reserva correlativos atómicamente en secuencia_poliza y asigna POL-AAAA-NNNNN a cada fila del lote', async () => {
    const createManyAndReturn = jest.fn().mockResolvedValue([
      { id: 'p-1', numero: 'POL-2026-00010' },
      { id: 'p-2', numero: 'POL-2026-00011' },
    ]);
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ ultimoNumero: 11 }]),
      poliza: { createManyAndReturn },
      cuota: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const repo = new PrismaImportacionesRepository(prisma as unknown as PrismaService, RELOJ);

    const resultado = await repo.insertarPolizas([polizaFila(2), polizaFila(3)]);

    expect(resultado).toEqual({ insertadas: 2, errores: [] });
    const [plantilla, ...valores] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray, unknown[]];
    expect(plantilla.join('?')).toMatch(/INSERT INTO "secuencia_poliza"/);
    expect(valores).toEqual([2026, 2, 2]);
    const datos = (createManyAndReturn.mock.calls[0][0] as { data: { numero: string }[] }).data;
    expect(datos.map((d) => d.numero)).toEqual(['POL-2026-00010', 'POL-2026-00011']);
    expect(tx.cuota.createMany).toHaveBeenCalledTimes(1);
  });
});
