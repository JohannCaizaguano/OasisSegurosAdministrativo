import { Global, Module } from '@nestjs/common';

import { EventosSeguridadService } from './eventos-seguridad.service';

@Global()
@Module({
  providers: [EventosSeguridadService],
  exports: [EventosSeguridadService],
})
export class SeguridadModule {}
