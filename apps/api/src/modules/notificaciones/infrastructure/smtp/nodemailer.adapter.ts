import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { PinoLogger } from 'nestjs-pino';

import type { NotificacionesPort } from '../../application/ports/notificaciones.port';
import type { Correo } from '../../domain/correo';
import { CONFIG_CORREO, type ConfiguracionCorreo } from './configuracion-correo';

/** Adaptador SMTP con Nodemailer (HT-12): un pool de conexiones reutilizado entre envíos. */
@Injectable()
export class NodemailerAdapter implements NotificacionesPort, OnApplicationBootstrap {
  private readonly transporte: Transporter;
  private readonly config: ConfiguracionCorreo;

  constructor(
    @Inject(CONFIG_CORREO) config: ConfiguracionCorreo,
    private readonly logger: PinoLogger,
  ) {
    this.config = config;
    this.logger.setContext(NodemailerAdapter.name);
    this.transporte = createTransport({
      pool: true,
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth:
        config.usuario && config.contrasena
          ? { user: config.usuario, pass: config.contrasena }
          : undefined,
    });
  }

  /** `verify()` al arrancar: un SMTP caído se registra y no tumba el worker (D14). */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.transporte.verify();
      this.logger.info(
        { host: this.config.host, port: this.config.port },
        'SMTP disponible para las notificaciones',
      );
    } catch (error) {
      this.logger.warn(
        { err: error, host: this.config.host, port: this.config.port },
        'El SMTP no responde; los correos se reintentarán desde la cola',
      );
    }
  }

  async enviar(para: string, correo: Correo): Promise<void> {
    await this.transporte.sendMail({
      from: this.config.remitente,
      to: para,
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
    });
  }
}
