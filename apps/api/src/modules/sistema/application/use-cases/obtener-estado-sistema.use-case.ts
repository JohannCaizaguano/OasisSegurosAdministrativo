import type { EstadoSistemaRespuesta } from '@oasis/shared';

import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import { TAREAS_SISTEMA, type DefinicionTareaSistema } from '../../domain/tareas';
import type { ComprobadorServiciosPort } from '../ports/comprobador-servicios.port';
import type { RegistroTareasPort, TareaEjecutada } from '../ports/registro-tareas.port';

/** HU-56: estado de los servicios y de las tareas programadas para el panel de ADMIN. */
export class ObtenerEstadoSistemaUseCase {
  constructor(
    private readonly comprobador: ComprobadorServiciosPort,
    private readonly registro: RegistroTareasPort,
  ) {}

  async ejecutar(): Promise<EstadoSistemaRespuesta> {
    const [servicios, ultimas] = await Promise.all([
      this.comprobador.comprobar(),
      this.ultimasEjecuciones(),
    ]);

    return {
      servicios,
      tareas: TAREAS_SISTEMA.map((tarea: DefinicionTareaSistema) => {
        const ultima = ultimas[tarea.nombre];
        return {
          nombre: tarea.nombre,
          horario: tarea.horario,
          ultimaEjecucionEn: ultima?.ejecutadaEn ?? null,
          estado: ultima?.estado ?? 'SIN_EJECUCION',
          ejecutable: tarea.ejecutable,
          motivoNoEjecutable: tarea.motivoNoEjecutable ?? null,
          detalle: ultima?.detalle ?? null,
        };
      }),
    };
  }

  private async ultimasEjecuciones(): Promise<Record<string, TareaEjecutada>> {
    try {
      // El panel no puede esperar a un Redis colgado: sin registro, las tareas quedan sin ejecución.
      return await conTiempoLimite(this.registro.leerUltimas(), 'Redis');
    } catch {
      return {};
    }
  }
}
