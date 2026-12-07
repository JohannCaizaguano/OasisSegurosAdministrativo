import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { MetricsService } from '../../infrastructure/metrics/metrics.service';
import { construirEventoSeguridad, type ContextoEventoSeguridad } from './eventos-seguridad';

@Injectable()
export class EventosSeguridadService {
  constructor(
    private readonly logger: PinoLogger,
    private readonly metrics: MetricsService,
  ) {
    this.logger.setContext(EventosSeguridadService.name);
  }

  registrar(ctx: ContextoEventoSeguridad): void {
    const evento = construirEventoSeguridad(ctx);
    this.logger.warn(evento, 'Evento de seguridad');
    this.metrics.eventosSeguridadTotal.inc({ tipo: ctx.tipo });
  }
}
