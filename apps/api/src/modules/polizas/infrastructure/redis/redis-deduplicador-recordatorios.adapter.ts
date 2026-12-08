import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';

import { REDIS_CLIENT } from '../../../../infrastructure/redis/redis.module';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import type { DeduplicadorRecordatoriosPort } from '../../application/ports/deduplicador-recordatorios.port';

@Injectable()
export class RedisDeduplicadorRecordatoriosAdapter implements DeduplicadorRecordatoriosPort {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async reservar(clave: string, ttlSegundos: number): Promise<boolean> {
    const res = await conTiempoLimite(this.redis.set(clave, '1', 'EX', ttlSegundos, 'NX'), 'Redis');
    return res === 'OK';
  }
}
