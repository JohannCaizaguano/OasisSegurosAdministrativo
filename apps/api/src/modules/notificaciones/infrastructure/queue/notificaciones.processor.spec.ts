import type { Job } from 'bullmq';
import type { PinoLogger } from 'nestjs-pino';

import { JOB_ENVIAR_CORREO } from '../../../../infrastructure/queue/queue.constants';
import type { NotificacionesPort } from '../../application/ports/notificaciones.port';
import type { Correo } from '../../domain/correo';
import type { ConfiguracionCorreo } from '../smtp/configuracion-correo';
import { NotificacionesProcessor } from './notificaciones.processor';

const CONFIG: ConfiguracionCorreo = {
  host: 'localhost',
  port: 1025,
  secure: false,
  remitente: 'Oasis Seguros <no-responder@oasis.local>',
  appPublicUrl: 'https://oasis.example.com',
};

const CUENTA = {
  plantilla: 'cuenta-creada',
  para: 'cliente@correo.ec',
  datos: { nombre: 'José Pérez', email: 'cliente@correo.ec', contrasenaTemporal: 'Temporal.123' },
};

function trabajo(data: unknown, attemptsMade = 0, attempts = 5): Job {
  return { name: JOB_ENVIAR_CORREO, data, attemptsMade, opts: { attempts } } as unknown as Job;
}

function crearProcesador(enviar = jest.fn().mockResolvedValue(undefined)) {
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const procesador = new NotificacionesProcessor(
    { enviar } as unknown as NotificacionesPort,
    CONFIG,
    logger as unknown as PinoLogger,
  );
  return { procesador, enviar, logger };
}

describe('NotificacionesProcessor', () => {
  it('renderiza la plantilla y la envía al destinatario', async () => {
    const { procesador, enviar, logger } = crearProcesador();

    await expect(procesador.process(trabajo(CUENTA))).resolves.toBe('ENVIADO');

    const [para, correo] = jest.mocked(enviar).mock.calls[0] as [string, Correo];
    expect(para).toBe('cliente@correo.ec');
    expect(correo.asunto).toBe('Su cuenta de Oasis Seguros está lista');
    expect(correo.html).toContain('Temporal.123');
    expect(correo.texto).toContain('Temporal.123');
    // El destinatario se registra enmascarado (D14).
    expect(logger.info).toHaveBeenCalledWith(
      { plantilla: 'cuenta-creada', para: 'c***@correo.ec' },
      'Correo enviado',
    );
  });

  it('ante un fallo del SMTP relanza el error para que la cola reintente', async () => {
    const enviar = jest.fn().mockRejectedValue(new Error('SMTP caído'));
    const { procesador, logger } = crearProcesador(enviar);

    await expect(procesador.process(trabajo(CUENTA))).rejects.toThrow('SMTP caído');

    expect(logger.warn).toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('en el último intento registra error con el destinatario enmascarado y sin el cuerpo', async () => {
    const enviar = jest.fn().mockRejectedValue(new Error('SMTP caído'));
    const { procesador, logger } = crearProcesador(enviar);

    await expect(procesador.process(trabajo(CUENTA, 4, 5))).rejects.toThrow('SMTP caído');

    expect(logger.error).toHaveBeenCalledTimes(1);
    const registro = JSON.stringify(jest.mocked(logger.error).mock.calls);
    expect(registro).toContain('c***@correo.ec');
    expect(registro).not.toContain('Temporal.123');
  });

  it('rechaza un job de una plantilla desconocida sin intentar enviar', async () => {
    const { procesador, enviar } = crearProcesador();

    await expect(
      procesador.process(trabajo({ plantilla: 'recordatorio', para: 'x@y.ec', datos: {} })),
    ).rejects.toThrow('plantilla o destinatario inválidos');
    expect(enviar).not.toHaveBeenCalled();
  });
});
