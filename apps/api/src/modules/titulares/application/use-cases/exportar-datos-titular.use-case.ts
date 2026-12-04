import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import { solicitudNoEsAcceso, solicitudNoResuelta } from '../../domain/errores';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type {
  ExportacionTitular,
  SolicitudesTitularRepositoryPort,
} from '../ports/solicitudes-titular.repository.port';

/** D13: el archivo del derecho de acceso. */
export interface ArchivoDatosTitular {
  nombreArchivo: string;
  contenido: ExportacionTitular & {
    generadoEn: string;
    solicitud: {
      id: string;
      tipo: string;
      recibidaEn: string;
      resueltaEn: string | null;
      nota: string | null;
    };
  };
}

/**
 * D13 (HU-53): los datos personales del cliente con sus pólizas, pagos y recibos, como archivo
 * JSON descargable. Solo después de resolver la solicitud de acceso.
 */
export class ExportarDatosTitularUseCase {
  constructor(
    private readonly solicitudes: SolicitudesTitularRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(solicitudId: string): Promise<ArchivoDatosTitular> {
    const solicitud = await this.solicitudes.buscarPorId(solicitudId);
    if (!solicitud) {
      throw new NoEncontradoError('Solicitud del titular', solicitudId);
    }
    if (solicitud.tipo !== 'ACCESO') {
      throw solicitudNoEsAcceso();
    }
    if (solicitud.estado !== 'RESUELTA') {
      throw solicitudNoResuelta();
    }

    const datos = await this.solicitudes.datosDelTitular(solicitud.clienteId);
    if (!datos) {
      throw new NoEncontradoError('Cliente', solicitud.clienteId);
    }

    return {
      nombreArchivo: `datos-titular-${solicitud.clienteId}.json`,
      contenido: {
        generadoEn: this.clock.ahora().toISOString(),
        solicitud: {
          id: solicitud.id,
          tipo: solicitud.tipo,
          recibidaEn: solicitud.recibidaEn,
          resueltaEn: solicitud.resueltaEn,
          nota: solicitud.nota,
        },
        ...datos,
      },
    };
  }
}
