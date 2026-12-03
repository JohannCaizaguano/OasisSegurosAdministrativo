import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type {
  AceptacionPoliticaRepositoryPort,
  RegistroAceptacionPolitica,
} from '../../application/ports/aceptacion-politica.repository.port';

@Injectable()
export class PrismaAceptacionPoliticaRepository implements AceptacionPoliticaRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(registro: RegistroAceptacionPolitica): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.aceptacionPolitica.create({
        data: {
          usuarioId: registro.usuarioId,
          version: registro.version,
          aceptadaEn: registro.aceptadaEn,
          ip: registro.ip,
        },
      }),
      this.prisma.usuario.update({
        where: { id: registro.usuarioId },
        data: {
          politicaVersion: registro.version,
          politicaAceptadaEn: registro.aceptadaEn,
        },
      }),
    ]);
  }
}
