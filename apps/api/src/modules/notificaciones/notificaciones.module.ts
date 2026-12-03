import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import {
  COLA_NOTIFICACIONES,
  OPCIONES_JOBS_NOTIFICACION,
} from '../../infrastructure/queue/queue.constants';
import { COLA_NOTIFICACIONES_PORT } from './application/ports/cola-notificaciones.port';
import { BullMqColaNotificacionesAdapter } from './infrastructure/queue/bullmq-cola-notificaciones.adapter';

/**
 * Cola `notificaciones` (ADR-023). El API solo encola; el envío lo monta el worker, que agrega
 * `NodemailerAdapter` y `NotificacionesProcessor`.
 */
@Module({
  imports: [
    BullModule.registerQueue({
      name: COLA_NOTIFICACIONES,
      defaultJobOptions: OPCIONES_JOBS_NOTIFICACION,
    }),
  ],
  providers: [{ provide: COLA_NOTIFICACIONES_PORT, useClass: BullMqColaNotificacionesAdapter }],
  exports: [COLA_NOTIFICACIONES_PORT],
})
export class NotificacionesModule {}
