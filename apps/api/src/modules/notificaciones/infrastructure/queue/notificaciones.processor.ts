import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { PLANTILLAS_CORREO } from '@oasis/shared';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';

import {
  COLA_NOTIFICACIONES,
  JOB_ENVIAR_CORREO,
} from '../../../../infrastructure/queue/queue.constants';
import {
  NOTIFICACIONES,
  type NotificacionesPort,
} from '../../application/ports/notificaciones.port';
import { enmascararDestinatario, type CorreoAEnviar } from '../../domain/correo';
import { componerCorreo } from '../../domain/plantillas';
import { CONFIG_CORREO, type ConfiguracionCorreo } from '../smtp/configuracion-correo';

/**
 * Procesador de la cola `notificaciones` (ADR-023): renderiza y envía con concurrencia 5. Los
 * reintentos (5 con espera exponencial desde 30 s) los pone la cola; aquí solo se decide el log.
 */
@Injectable()
@Processor(COLA_NOTIFICACIONES, { concurrency: 5 })
export class NotificacionesProcessor extends WorkerHost {
  constructor(
    @Inject(NOTIFICACIONES) private readonly notificaciones: NotificacionesPort,
    @Inject(CONFIG_CORREO) private readonly config: ConfiguracionCorreo,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(NotificacionesProcessor.name);
  }

  override async process(job: Job): Promise<string> {
    if (job.name !== JOB_ENVIAR_CORREO) {
      throw new Error(`Job desconocido en la cola de notificaciones: ${job.name}`);
    }

    const trabajo = leerTrabajo(job.data);
    const destinatario = enmascararDestinatario(trabajo.para);
    const correo = componerCorreo(trabajo, this.config.appPublicUrl);

    try {
      await this.notificaciones.enviar(trabajo.para, correo);
    } catch (error) {
      // Nunca el cuerpo ni la contraseña temporal: solo la plantilla y el destinatario enmascarado.
      const contexto = {
        plantilla: trabajo.plantilla,
        para: destinatario,
        intento: job.attemptsMade + 1,
        err: error,
      };
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
        this.logger.error(contexto, 'Correo no enviado: se agotaron los intentos');
      } else {
        this.logger.warn(contexto, 'Correo no enviado: se reintentará');
      }
      throw error;
    }

    this.logger.info({ plantilla: trabajo.plantilla, para: destinatario }, 'Correo enviado');
    return 'ENVIADO';
  }
}

/**
 * El job lo escribe el API con el tipo `CorreoAEnviar`; aquí solo se comprueba la plantilla, que es
 * lo que decide qué datos hacen falta.
 */
function leerTrabajo(datos: unknown): CorreoAEnviar {
  if (typeof datos !== 'object' || datos === null) {
    throw new Error('Job de notificación sin datos');
  }
  const trabajo = datos as Partial<CorreoAEnviar>;
  if (
    typeof trabajo.para !== 'string' ||
    !PLANTILLAS_CORREO.includes(trabajo.plantilla as (typeof PLANTILLAS_CORREO)[number])
  ) {
    throw new Error('Job de notificación con plantilla o destinatario inválidos');
  }
  return trabajo as CorreoAEnviar;
}
