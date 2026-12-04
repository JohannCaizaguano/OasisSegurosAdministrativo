import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';

import { REDIS_CLIENT } from '../../../../infrastructure/redis/redis.module';
import { ErrorDependenciaExterna } from '../../../../shared-kernel/domain-error';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import {
  vistaPreviaGuardadaSchema,
  type AlmacenVistaPreviaPort,
  type VistaPreviaGuardada,
} from '../../application/ports/almacen-vista-previa.port';
import { TTL_VISTA_PREVIA_SEGUNDOS } from '../../domain/limites';

const PREFIJO = 'importacion:';

@Injectable()
export class RedisAlmacenVistaPreviaAdapter implements AlmacenVistaPreviaPort {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async guardar(id: string, vista: VistaPreviaGuardada): Promise<void> {
    await this.conFallo(
      this.redis.set(this.clave(id), JSON.stringify(vista), 'EX', TTL_VISTA_PREVIA_SEGUNDOS),
    );
  }

  async leer(id: string): Promise<VistaPreviaGuardada | null> {
    return this.interpretar(await this.conFallo(this.redis.get(this.clave(id))));
  }

  async tomar(id: string): Promise<VistaPreviaGuardada | null> {
    return this.interpretar(await this.conFallo(this.redis.getdel(this.clave(id))));
  }

  private interpretar(guardado: string | null): VistaPreviaGuardada | null {
    if (!guardado) return null;
    try {
      const validado = vistaPreviaGuardadaSchema.safeParse(JSON.parse(guardado));
      return validado.success ? validado.data : null;
    } catch {
      return null;
    }
  }

  private clave(id: string): string {
    return `${PREFIJO}${id}`;
  }

  /** Un Redis caído no puede dejar la confirmación a medias: 502 y el usuario reintenta. */
  private async conFallo<T>(operacion: Promise<T>): Promise<T> {
    try {
      return await conTiempoLimite(operacion, 'Redis');
    } catch {
      throw new ErrorDependenciaExterna('No se pudo acceder a la vista previa de la importación');
    }
  }
}
