import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { PinoLogger } from 'nestjs-pino';

import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { REDIS_CLIENT } from '../../../infrastructure/redis/redis.module';
import { conTiempoLimite } from '../../../shared-kernel/tiempo-limite';
import type {
  AvisosPersonalPort,
  DatosAvisoPersonal,
} from '../application/ports/avisos-personal.port';
import {
  COLA_NOTIFICACIONES_PORT,
  type ColaNotificacionesPort,
} from '../application/ports/cola-notificaciones.port';

const COOLDOWN_AVISO_SEGUNDOS = 6 * 3_600;

/** HU-79: notifica a los administradores activos respetando un cooldown de 6 h por tipo/clave. */
@Injectable()
export class AvisosPersonalService implements AvisosPersonalPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(COLA_NOTIFICACIONES_PORT) private readonly cola: ColaNotificacionesPort,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AvisosPersonalService.name);
  }

  async notificar(datos: DatosAvisoPersonal): Promise<number> {
    const claveRedis = `aviso-personal:${datos.tipo}:${datos.clave}`;
    let reservado: 'OK' | null;
    try {
      reservado = await conTiempoLimite(
        this.redis.set(claveRedis, '1', 'EX', COOLDOWN_AVISO_SEGUNDOS, 'NX'),
        'Redis',
      );
    } catch (error) {
      this.logger.warn(
        { tipo: datos.tipo, clave: datos.clave, err: error },
        'No se pudo consultar el cooldown del aviso interno al personal',
      );
      return 0;
    }
    if (reservado !== 'OK') {
      return 0;
    }

    try {
      const admins = await this.prisma.usuario.findMany({
        where: { rol: 'ADMIN', activo: true },
        select: { email: true },
      });

      let enviados = 0;
      for (const admin of admins) {
        await this.cola.encolar({
          plantilla: 'aviso-personal',
          para: admin.email,
          datos: {
            asunto: datos.asunto,
            titulo: datos.titulo,
            mensaje: datos.mensaje,
            enlace: datos.enlace,
          },
        });
        enviados += 1;
      }
      return enviados;
    } catch (error) {
      // Si el envío falla, el cooldown no puede bloquear el reintento durante 6 h.
      await this.liberarCooldown(claveRedis, datos, error);
      return 0;
    }
  }

  private async liberarCooldown(
    clave: string,
    datos: DatosAvisoPersonal,
    error: unknown,
  ): Promise<void> {
    try {
      await conTiempoLimite(this.redis.del(clave), 'Redis');
    } catch (errorDel) {
      this.logger.warn(
        { tipo: datos.tipo, clave: datos.clave, err: errorDel },
        'No se pudo liberar el cooldown del aviso interno al personal',
      );
    }
    this.logger.warn(
      { tipo: datos.tipo, clave: datos.clave, err: error },
      'No se pudo encolar el aviso interno al personal',
    );
  }
}
