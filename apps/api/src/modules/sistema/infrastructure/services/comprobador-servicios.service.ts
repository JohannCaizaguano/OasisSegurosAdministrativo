import type { EstadoServicio } from '@oasis/shared';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import type { PublicClient } from 'viem';

import { PUBLIC_CLIENT } from '../../../../infrastructure/blockchain/blockchain.constants';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { REDIS_CLIENT } from '../../../../infrastructure/redis/redis.module';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import type { ComprobadorServiciosPort } from '../../application/ports/comprobador-servicios.port';
import {
  REGISTRO_TAREAS,
  type RegistroTareasPort,
} from '../../application/ports/registro-tareas.port';

const LIMITE_MS = 2_000;
const LIMITE_RPC_MS = 1_500;
/** Dos latidos perdidos del worker (cada 30 s) ya son un problema. */
const LATIDO_VENCIDO_MS = 90_000;

@Injectable()
export class ComprobadorServiciosService implements ComprobadorServiciosPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(PUBLIC_CLIENT) private readonly publicClient: PublicClient,
    @Inject(REGISTRO_TAREAS) private readonly registro: RegistroTareasPort,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
  ) {}

  async comprobar(): Promise<EstadoServicio[]> {
    const inicio = Date.now();
    const [baseDatos, redis, worker, red] = await Promise.all([
      this.medir('PostgreSQL', () => this.prisma.$queryRaw`SELECT 1`, LIMITE_MS, 'CAIDO'),
      this.medir('Redis', () => this.redis.ping(), LIMITE_MS, 'CAIDO'),
      this.worker(),
      this.red(),
    ]);
    return [
      {
        nombre: 'API',
        estado: 'OK',
        latenciaMs: Math.max(0, Date.now() - inicio),
        detalle: 'En ejecución',
      },
      baseDatos,
      redis,
      worker,
      red,
    ];
  }

  private async medir(
    nombre: string,
    operacion: () => Promise<unknown>,
    limiteMs: number,
    estadoDeFallo: 'CAIDO' | 'DEGRADADO',
  ): Promise<EstadoServicio> {
    const inicio = Date.now();
    try {
      await conTiempoLimite(operacion(), nombre, limiteMs);
      return { nombre, estado: 'OK', latenciaMs: Date.now() - inicio, detalle: null };
    } catch (error) {
      return { nombre, estado: estadoDeFallo, latenciaMs: null, detalle: mensaje(error) };
    }
  }

  private async worker(): Promise<EstadoServicio> {
    const nombre = 'Worker';
    try {
      const latido = await conTiempoLimite(this.registro.leerLatido(), 'Redis', LIMITE_MS);
      if (!latido) {
        return { nombre, estado: 'CAIDO', latenciaMs: null, detalle: 'Sin latido del worker' };
      }
      const edad = this.clock.ahora().getTime() - Date.parse(latido);
      if (!Number.isFinite(edad)) {
        return {
          nombre,
          estado: 'DEGRADADO',
          latenciaMs: null,
          detalle: 'El latido del worker no tiene una fecha válida',
        };
      }
      const latenciaMs = Math.max(0, edad);
      if (edad > LATIDO_VENCIDO_MS) {
        return { nombre, estado: 'DEGRADADO', latenciaMs, detalle: 'El worker no late' };
      }
      return { nombre, estado: 'OK', latenciaMs, detalle: 'Latido reciente' };
    } catch (error) {
      return { nombre, estado: 'DEGRADADO', latenciaMs: null, detalle: mensaje(error) };
    }
  }

  /** Solo lectura de la cadena (getChainId): no cuesta gas ni bloquea el panel. */
  private red(): Promise<EstadoServicio> {
    return this.medir('Red', () => this.publicClient.getChainId(), LIMITE_RPC_MS, 'DEGRADADO');
  }
}

function mensaje(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
