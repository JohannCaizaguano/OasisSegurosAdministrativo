import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type {
  RegistroTokenRecuperacion,
  TokensRecuperacionPort,
} from '../../application/ports/tokens-recuperacion.port';

@Injectable()
export class PrismaTokensRecuperacionRepository implements TokensRecuperacionPort {
  constructor(private readonly prisma: PrismaService) {}

  async crear(
    usuarioId: string,
    tokenHash: string,
    expiraEn: Date,
    ahora: Date = new Date(),
  ): Promise<void> {
    // D4: un token nuevo invalida los anteriores sin usar del mismo usuario en la misma transacción.
    await this.prisma.$transaction([
      this.prisma.tokenRecuperacion.updateMany({
        where: { usuarioId, usadoEn: null },
        data: { usadoEn: ahora },
      }),
      this.prisma.tokenRecuperacion.create({
        data: { usuarioId, tokenHash, expiraEn },
      }),
    ]);
  }

  async buscarPorHash(tokenHash: string): Promise<RegistroTokenRecuperacion | null> {
    const fila = await this.prisma.tokenRecuperacion.findUnique({
      where: { tokenHash },
      select: { id: true, usuarioId: true, expiraEn: true, usadoEn: true },
    });
    return fila ?? null;
  }

  async marcarUsado(id: string, usadoEn: Date): Promise<boolean> {
    const { count } = await this.prisma.tokenRecuperacion.updateMany({
      where: { id, usadoEn: null },
      data: { usadoEn },
    });
    return count === 1;
  }
}
