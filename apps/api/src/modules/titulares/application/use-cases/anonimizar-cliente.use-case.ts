import { randomUUID } from 'node:crypto';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import { datosAnonimizadosCliente, datosAnonimizadosUsuario } from '../../domain/anonimizacion';
import type { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';

/** Ruta de la que cuelga la acción, como la escribe `AuditoriaInterceptor` en el detalle. */
const RUTA_RESOLVER = '/:id/resolver';

export interface DatosAnonimizacion {
  resueltaPorId: string;
  nota: string;
  ip: string | null;
}

/**
 * D13 (HU-53): eliminación de los datos del titular. Anonimiza el cliente, su cuenta y sus
 * recibos en una sola transacción y, ya con el commit hecho, cierra las sesiones y deja la
 * entrada `ANONIMIZAR` sobre `Cliente` en la bitácora (sin valores personales).
 */
export class AnonimizarClienteUseCase {
  constructor(
    private readonly solicitudes: SolicitudesTitularRepositoryPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly auditoria: RegistrarAccionUseCase,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(
    solicitud: SolicitudTitular,
    datos: DatosAnonimizacion,
  ): Promise<SolicitudTitular> {
    const clienteId = solicitud.clienteId;
    const { solicitud: resuelta, usuarioId } = await this.solicitudes.eliminarTitular({
      solicitudId: solicitud.id,
      resueltaPorId: datos.resueltaPorId,
      resueltaEn: this.clock.ahora(),
      nota: datos.nota,
      cliente: datosAnonimizadosCliente(clienteId, randomUUID()),
      usuario: datosAnonimizadosUsuario(clienteId),
    });

    // Fuera de la transacción: Redis no participa en ella. La cuenta ya está desactivada, así que
    // un fallo aquí no deja una sesión con datos personales que mostrar.
    if (usuarioId) {
      await this.sesiones.cerrarTodas(usuarioId);
    }

    await this.auditoria.ejecutar({
      usuarioId: datos.resueltaPorId,
      accion: 'ANONIMIZAR',
      entidad: 'Cliente',
      entidadId: clienteId,
      ip: datos.ip,
      detalle: { metodo: 'POST', ruta: RUTA_RESOLVER, requestId: null },
    });

    return resuelta;
  }
}
