import { ConflictoError, NoEncontradoError } from '../../../../shared-kernel/domain-error';
import { buscarTareaSistema } from '../../domain/tareas';
import type { RegistroTareasPort } from '../ports/registro-tareas.port';

/** HU-56: el ADMIN pide que el worker ejecute una tarea programada ahora. */
export class SolicitarEjecucionTareaUseCase {
  constructor(private readonly registro: RegistroTareasPort) {}

  async ejecutar(nombre: string): Promise<{ nombre: string }> {
    const tarea = buscarTareaSistema(nombre);
    if (!tarea) {
      throw new NoEncontradoError('Tarea', nombre);
    }
    if (!tarea.ejecutable) {
      throw new ConflictoError('La tarea no se puede ejecutar manualmente', {
        motivo: 'TAREA_NO_EJECUTABLE',
        detalle: tarea.motivoNoEjecutable,
      });
    }
    await this.registro.solicitarEjecucion(nombre);
    return { nombre };
  }
}
