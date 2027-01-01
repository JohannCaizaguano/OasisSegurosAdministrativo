import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaTokensRecuperacionRepository } from './prisma-tokens-recuperacion.repository';

describe('PrismaTokensRecuperacionRepository (HU-31)', () => {
  it('al crear invalida tokens previos sin usar y guarda el nuevo hash en una transacción', async () => {
    const updateMany = jest.fn().mockReturnValue('op-invalidar');
    const create = jest.fn().mockReturnValue('op-crear');
    const $transaction = jest.fn().mockResolvedValue([{}, {}]);
    const prisma = {
      tokenRecuperacion: { updateMany, create, findUnique: jest.fn() },
      $transaction,
    } as unknown as PrismaService;

    const repo = new PrismaTokensRecuperacionRepository(prisma);
    const ahora = new Date('2027-01-01T16:00:00.000Z');
    const expira = new Date('2027-01-01T16:30:00.000Z');

    await repo.crear('usr-1', 'sha256-hash', expira, ahora);

    expect(updateMany).toHaveBeenCalledWith({
      where: { usuarioId: 'usr-1', usadoEn: null },
      data: { usadoEn: ahora },
    });
    expect(create).toHaveBeenCalledWith({
      data: { usuarioId: 'usr-1', tokenHash: 'sha256-hash', expiraEn: expira },
    });
    expect($transaction).toHaveBeenCalledWith(['op-invalidar', 'op-crear']);
  });

  it('marcarUsado devuelve true solo si el token seguía sin usar', async () => {
    const updateMany = jest
      .fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    const prisma = {
      tokenRecuperacion: { updateMany },
    } as unknown as PrismaService;
    const repo = new PrismaTokensRecuperacionRepository(prisma);
    const ahora = new Date('2027-01-01T16:10:00.000Z');

    await expect(repo.marcarUsado('tok-1', ahora)).resolves.toBe(true);
    await expect(repo.marcarUsado('tok-1', ahora)).resolves.toBe(false);
  });
});
