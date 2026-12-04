import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  COLA_NOTIFICACIONES,
  JOB_ENVIAR_CORREO,
} from '../../../../infrastructure/queue/queue.constants';
import type { ColaNotificacionesPort } from '../../application/ports/cola-notificaciones.port';
import type { CorreoAEnviar } from '../../domain/correo';

/** Productor de la cola `notificaciones`: el worker es el único que envía (ADR-006). */
@Injectable()
export class BullMqColaNotificacionesAdapter implements ColaNotificacionesPort {
  constructor(@InjectQueue(COLA_NOTIFICACIONES) private readonly cola: Queue) {}

  async encolar(correo: CorreoAEnviar): Promise<void> {
    await this.cola.add(JOB_ENVIAR_CORREO, correo);
  }
}
