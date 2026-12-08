import { fechaEnGuayaquil } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { fechaParaCorreo } from '../../../notificaciones/domain/correo';
import type { DeduplicadorRecordatoriosPort } from '../ports/deduplicador-recordatorios.port';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';

const DIAS_ANTICIPACION = 5;
const TTL_DEDUPLICACION_SEGUNDOS = 48 * 3_600;

function sumarDiasIso(iso: string, dias: number): string {
  const fecha = new Date(`${iso}T00:00:00.000Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

export interface ResultadoRecordatoriosCuotas {
  fechaObjetivo: string;
  enviados: number;
  omitidos: number;
  duracionMs: number;
}

/** HU-40: recuerda por correo las cuotas pendientes/parciales de pólizas vigentes 5 días antes de vencer. */
export class EnviarRecordatoriosCuotasUseCase {
  constructor(
    private readonly polizas: PolizasRepositoryPort,
    private readonly deduplicador: DeduplicadorRecordatoriosPort,
    private readonly colaNotificaciones: ColaNotificacionesPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(): Promise<ResultadoRecordatoriosCuotas> {
    const inicio = this.clock.ahora();
    const hoy = fechaEnGuayaquil(inicio);
    const fechaObjetivo = sumarDiasIso(hoy, DIAS_ANTICIPACION);
    const cuotas = await this.polizas.listarCuotasPorVencerEnFecha(fechaObjetivo);

    let enviados = 0;
    let omitidos = 0;

    for (const cuota of cuotas) {
      if (!cuota.clienteEmail) {
        omitidos += 1;
        continue;
      }

      const clave = `recordatorio:cuota:${cuota.cuotaId}:${cuota.fechaVencimiento}`;
      const reservado = await this.deduplicador.reservar(clave, TTL_DEDUPLICACION_SEGUNDOS);
      if (!reservado) {
        omitidos += 1;
        continue;
      }

      await this.colaNotificaciones.encolar({
        plantilla: 'recordatorio-cuota',
        para: cuota.clienteEmail,
        datos: {
          nombre: cuota.clienteNombre,
          numeroPoliza: cuota.numeroPoliza,
          numeroCuota: cuota.numeroCuota,
          montoPendiente: cuota.montoPendiente,
          fechaVencimiento: fechaParaCorreo(cuota.fechaVencimiento),
        },
      });
      enviados += 1;
    }

    return {
      fechaObjetivo,
      enviados,
      omitidos,
      duracionMs: this.clock.ahora().getTime() - inicio.getTime(),
    };
  }
}
