import type { CrearSolicitudTitularInput } from '@oasis/shared';
import { randomUUID } from 'node:crypto';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';

export interface DatosRegistrarSolicitud extends CrearSolicitudTitularInput {
  /** HU-84: detalle libre del cliente; viaja aparte de la nota del personal. */
  detalle?: string;
}

/** D12 (HU-53): registra la solicitud con su tipo y su vencimiento a 10 días. */
export class RegistrarSolicitudUseCase {
  constructor(
    private readonly solicitudes: SolicitudesTitularRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(datos: DatosRegistrarSolicitud): Promise<SolicitudTitular> {
    const cliente = await this.solicitudes.buscarCliente(datos.clienteId);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', datos.clienteId);
    }
    return this.solicitudes.crear(
      SolicitudTitular.nueva({
        id: randomUUID(),
        clienteId: cliente.id,
        clienteNombre: cliente.nombre,
        tipo: datos.tipo,
        recibidaEn: this.clock.ahora(),
        detalleCliente: datos.detalle,
      }),
    );
  }
}
