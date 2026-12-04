import type { Rol } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError, ProhibidoError } from '../../../../shared-kernel/domain-error';
import type { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';
import { AnonimizarClienteUseCase } from './anonimizar-cliente.use-case';

export interface DatosResolucion {
  nota: string;
  usuarioId: string;
  rol: Rol;
  ip: string | null;
}

/**
 * D12 (HU-53): resuelve una solicitud con su nota. La eliminación (D13) delega en
 * `AnonimizarClienteUseCase` y exige ADMIN; el OPERADOR recibe 403.
 */
export class ResolverSolicitudUseCase {
  constructor(
    private readonly solicitudes: SolicitudesTitularRepositoryPort,
    private readonly anonimizar: AnonimizarClienteUseCase,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(solicitudId: string, datos: DatosResolucion): Promise<SolicitudTitular> {
    const solicitud = await this.solicitudes.buscarPorId(solicitudId);
    if (!solicitud) {
      throw new NoEncontradoError('Solicitud del titular', solicitudId);
    }
    // El dominio decide si la solicitud sigue pendiente; el repositorio lo vuelve a exigir al escribir.
    solicitud.exigirPendiente();
    if (solicitud.soloAdmin() && datos.rol !== 'ADMIN') {
      throw new ProhibidoError('Solo el administrador puede eliminar los datos del titular');
    }
    if (solicitud.soloAdmin()) {
      return this.anonimizar.ejecutar(solicitud, {
        resueltaPorId: datos.usuarioId,
        nota: datos.nota,
        ip: datos.ip,
      });
    }
    return this.solicitudes.resolver(solicitudId, {
      resueltaPorId: datos.usuarioId,
      resueltaEn: this.clock.ahora(),
      nota: datos.nota,
    });
  }
}
