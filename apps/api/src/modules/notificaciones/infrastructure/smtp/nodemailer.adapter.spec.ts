import type { PinoLogger } from 'nestjs-pino';
import { createTransport } from 'nodemailer';

import type { ConfiguracionCorreo } from './configuracion-correo';
import { NodemailerAdapter } from './nodemailer.adapter';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const CONFIG: ConfiguracionCorreo = {
  host: 'localhost',
  port: 1025,
  secure: false,
  remitente: 'Oasis Seguros <no-responder@oasis.local>',
  appPublicUrl: 'http://localhost:5173',
};

function crearAdaptador(verify = jest.fn().mockResolvedValue(true)) {
  const transporte = { verify, sendMail: jest.fn().mockResolvedValue({}) };
  jest
    .mocked(createTransport)
    .mockReturnValue(transporte as unknown as ReturnType<typeof createTransport>);
  const logger = { setContext: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const adaptador = new NodemailerAdapter(CONFIG, logger as unknown as PinoLogger);
  return { adaptador, transporte, logger };
}

describe('NodemailerAdapter', () => {
  it('crea el transporte con pool y la configuración SMTP del entorno', () => {
    crearAdaptador();

    expect(createTransport).toHaveBeenCalledWith({
      pool: true,
      host: 'localhost',
      port: 1025,
      secure: false,
      auth: undefined,
    });
  });

  it('envía asunto, HTML y texto plano al destinatario', async () => {
    const { adaptador, transporte } = crearAdaptador();

    await adaptador.enviar('cliente@correo.ec', {
      asunto: 'Asunto',
      html: '<p>Hola</p>',
      texto: 'Hola',
    });

    expect(transporte.sendMail).toHaveBeenCalledWith({
      from: CONFIG.remitente,
      to: 'cliente@correo.ec',
      subject: 'Asunto',
      text: 'Hola',
      html: '<p>Hola</p>',
    });
  });

  it('si el SMTP no responde al arrancar registra warn y no tumba el worker', async () => {
    const verify = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const { adaptador, logger } = crearAdaptador(verify);

    await expect(adaptador.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('al arrancar con el SMTP disponible deja el registro informativo', async () => {
    const { adaptador, logger } = crearAdaptador();

    await adaptador.onApplicationBootstrap();

    expect(logger.info).toHaveBeenCalled();
  });
});
