import { Module } from '@nestjs/common';

import { ALMACEN_ARCHIVOS_PORT } from './almacen-archivos.port';
import { DiscoAlmacenArchivosAdapter } from './disco-almacen-archivos.adapter';

@Module({
  providers: [{ provide: ALMACEN_ARCHIVOS_PORT, useClass: DiscoAlmacenArchivosAdapter }],
  exports: [ALMACEN_ARCHIVOS_PORT],
})
export class ArchivosModule {}
