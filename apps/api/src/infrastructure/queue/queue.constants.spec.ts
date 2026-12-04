import { OPCIONES_JOBS_NOTIFICACION } from './queue.constants';

describe('OPCIONES_JOBS_NOTIFICACION', () => {
  it('elimina también los jobs fallidos: llevan la contraseña temporal en claro', () => {
    expect(OPCIONES_JOBS_NOTIFICACION.removeOnComplete).toBe(true);
    expect(OPCIONES_JOBS_NOTIFICACION.removeOnFail).toBe(true);
  });
});
