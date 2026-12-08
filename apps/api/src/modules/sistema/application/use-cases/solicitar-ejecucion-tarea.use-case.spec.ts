import type { RegistroTareasPort } from '../ports/registro-tareas.port';
import { SolicitarEjecucionTareaUseCase } from './solicitar-ejecucion-tarea.use-case';

function crear() {
  const registro = {
    solicitarEjecucion: jest.fn().mockResolvedValue(undefined),
  } as unknown as RegistroTareasPort;
  return { caso: new SolicitarEjecucionTareaUseCase(registro), registro };
}

describe('SolicitarEjecucionTareaUseCase (HU-56)', () => {
  it('encola la ejecución de una tarea conocida', async () => {
    const { caso, registro } = crear();

    await expect(caso.ejecutar('vencimiento-cuotas')).resolves.toEqual({
      nombre: 'vencimiento-cuotas',
    });
    expect(registro.solicitarEjecucion).toHaveBeenCalledWith('vencimiento-cuotas');
  });

  it('una tarea desconocida responde 404', async () => {
    const { caso, registro } = crear();

    await expect(caso.ejecutar('borrar-todo')).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(registro.solicitarEjecucion).not.toHaveBeenCalled();
  });

  it('una tarea que no admite ejecución manual responde 409 con su motivo', async () => {
    const { caso, registro } = crear();

    await expect(caso.ejecutar('recordatorio-cuotas')).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: expect.objectContaining({ motivo: 'TAREA_NO_EJECUTABLE' }),
    });
    expect(registro.solicitarEjecucion).not.toHaveBeenCalled();
  });
});
