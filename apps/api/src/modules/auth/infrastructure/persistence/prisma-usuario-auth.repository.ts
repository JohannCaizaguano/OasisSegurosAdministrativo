import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type {
  DatosPerfilPersonal,
  UsuarioAuthRepositoryPort,
} from '../../application/ports/usuario-auth.repository.port';

interface FilaUsuario {
  id: string;
  email: string;
  passwordHash: string;
  nombre: string;
  cargo?: string | null;
  rol: 'ADMIN' | 'OPERADOR' | 'CLIENTE';
  activo: boolean;
  clienteId: string | null;
  debeCambiarContrasena: boolean;
  politicaVersion: string | null;
  politicaAceptadaEn: Date | null;
  totpActivo?: boolean;
  totpSecreto?: string | null;
  totpCodigosRecuperacion?: string[];
}

@Injectable()
export class PrismaUsuarioAuthRepository implements UsuarioAuthRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async buscarPorEmail(email: string): Promise<UsuarioCredenciales | null> {
    const fila = await this.prisma.usuario.findUnique({ where: { email } });
    return fila ? this.mapear(fila) : null;
  }

  async buscarPorId(id: string): Promise<UsuarioCredenciales | null> {
    const fila = await this.prisma.usuario.findUnique({ where: { id } });
    return fila ? this.mapear(fila) : null;
  }

  async actualizarPasswordHash(
    id: string,
    passwordHash: string,
    debeCambiarContrasena?: boolean,
  ): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: {
        passwordHash,
        ...(debeCambiarContrasena === undefined ? {} : { debeCambiarContrasena }),
      },
    });
  }

  async actualizarPerfil(id: string, datos: DatosPerfilPersonal): Promise<UsuarioCredenciales> {
    const fila = await this.prisma.usuario.update({
      where: { id },
      data: { nombre: datos.nombre, cargo: datos.cargo },
    });
    return this.mapear(fila);
  }

  async registrarUltimoIngreso(id: string, fecha: Date): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { ultimoIngresoEn: fecha },
    });
  }

  async guardarSecretoTotpPendiente(id: string, secreto: string): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { totpSecreto: secreto, totpActivo: false },
    });
  }

  async activarTotp(id: string, codigosRecuperacionHashes: string[]): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { totpActivo: true, totpCodigosRecuperacion: codigosRecuperacionHashes },
    });
  }

  async desactivarTotp(id: string): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { totpActivo: false, totpSecreto: null, totpCodigosRecuperacion: [] },
    });
  }

  async actualizarCodigosRecuperacionTotp(
    id: string,
    codigosRecuperacionHashes: string[],
  ): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { totpCodigosRecuperacion: codigosRecuperacionHashes },
    });
  }

  private mapear(fila: FilaUsuario): UsuarioCredenciales {
    return UsuarioCredenciales.reconstituir({
      id: fila.id,
      email: fila.email,
      passwordHash: fila.passwordHash,
      rol: fila.rol,
      activo: fila.activo,
      clienteId: fila.clienteId,
      nombre: fila.nombre,
      cargo: fila.cargo ?? null,
      debeCambiarContrasena: fila.debeCambiarContrasena,
      politicaVersion: fila.politicaVersion,
      politicaAceptadaEn: fila.politicaAceptadaEn?.toISOString() ?? null,
      totpActivo: fila.totpActivo ?? false,
      totpSecreto: fila.totpSecreto ?? null,
      totpCodigosRecuperacion: fila.totpCodigosRecuperacion ?? [],
    });
  }
}
