import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { PinoLogger } from 'nestjs-pino';

import { REDIS_CLIENT } from '../../../../infrastructure/redis/redis.module';
import { ErrorDependenciaExterna } from '../../../../shared-kernel/domain-error';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import type { AlmacenDesafiosTotpPort } from '../../application/ports/almacen-desafios-totp.port';

const PREFIJO = 'totp:desafio:';

@Injectable()
export class RedisAlmacenDesafiosTotpAdapter implements AlmacenDesafiosTotpPort {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RedisAlmacenDesafiosTotpAdapter.name);
  }

  async guardar(desafioHash: string, usuarioId: string, ttlSegundos: number): Promise<void> {
    await this.conFalloCerrado(
      this.redis.set(this.clave(desafioHash), usuarioId, 'EX', ttlSegundos),
    );
  }

  async obtenerUsuarioId(desafioHash: string): Promise<string | null> {
    return this.conFalloCerrado(this.redis.get(this.clave(desafioHash)));
  }

  async eliminar(desafioHash: string): Promise<void> {
    await this.conFalloCerrado(this.redis.del(this.clave(desafioHash)));
  }

  private clave(desafioHash: string): string {
    return `${PREFIJO}${desafioHash}`;
  }

  private async conFalloCerrado<T>(operacion: Promise<T>): Promise<T> {
    try {
      return await conTiempoLimite(operacion, 'Redis');
    } catch (error: unknown) {
      this.logger.error({ err: error }, 'Fallo de Redis en el almacén de desafíos TOTP');
      throw new ErrorDependenciaExterna('No se pudo procesar el desafío de verificación');
    }
  }
}
