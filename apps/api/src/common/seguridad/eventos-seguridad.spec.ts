import type { PinoLogger } from 'nestjs-pino';

import { PINO_REDACT_PATHS } from '../../app.module';
import { MetricsService } from '../../infrastructure/metrics/metrics.service';
import { construirEventoSeguridad, TIPO_EVENTO_SEGURIDAD, truncarIp } from './eventos-seguridad';
import { EventosSeguridadService } from './eventos-seguridad.service';

describe('truncarIp (HT-07)', () => {
  it.each([
    ['190.152.10.45', '190.152.10.0/24'],
    ['::ffff:190.152.10.45', '190.152.10.0/24'],
    ['::FFFF:10.20.30.40', '10.20.30.0/24'],
    ['2001:db8:85a3::8a2e:370:7334', '2001:db8:85a3::/48'],
    ['2001:0db8:0000:0000:0000:ff00:0042:8329', '2001:0db8:0000::/48'],
    ['::1', '0:0:0::/48'],
    ['', 'desconocida'],
    [undefined, 'desconocida'],
    ['no-es-una-ip', 'desconocida'],
    ['999.152.10.45', 'desconocida'],
  ])('trunca %p en %p', (entrada, esperado) => {
    expect(truncarIp(entrada)).toBe(esperado);
  });
});

describe('construirEventoSeguridad (HT-07)', () => {
  it('expone solo los tipos cerrados de eventos de seguridad', () => {
    expect(TIPO_EVENTO_SEGURIDAD).toEqual([
      'LOGIN_FALLIDO',
      'NO_AUTENTICADO',
      'PROHIBIDO',
      'LIMITE',
      'CAMBIO_CONTRASENA',
      'CAMBIO_ROL',
    ]);
  });

  it('arma el evento estructurado sin PII y con IP truncada', () => {
    const evento = construirEventoSeguridad({
      tipo: 'LOGIN_FALLIDO',
      requestId: 'req-123',
      ruta: '/api/v1/auth/login',
      metodo: 'POST',
      ip: '::ffff:190.152.10.45',
    });

    expect(evento).toEqual({
      evento: 'seguridad',
      tipo: 'LOGIN_FALLIDO',
      requestId: 'req-123',
      ruta: '/api/v1/auth/login',
      metodo: 'POST',
      ipRed: '190.152.10.0/24',
    });
    expect(Object.keys(evento)).not.toEqual(
      expect.arrayContaining(['email', 'correo', 'nombre', 'identificacion', 'password', 'body']),
    );
  });

  it('incluye usuarioId cuando está disponible', () => {
    const evento = construirEventoSeguridad({
      tipo: 'CAMBIO_CONTRASENA',
      requestId: 'req-456',
      ruta: '/api/v1/auth/cambiar-contrasena',
      metodo: 'POST',
      usuarioId: 'u-1',
      ip: '190.152.10.45',
    });

    expect(evento.usuarioId).toBe('u-1');
  });

  it('retira la cadena de consulta de ruta para no filtrar PII de parámetros como ?q=', () => {
    const evento = construirEventoSeguridad({
      tipo: 'PROHIBIDO',
      requestId: 'req-789',
      ruta: '/api/v1/clientes?q=1710034065&email=ana@oasis.com',
      metodo: 'GET',
      ip: '190.152.10.45',
    });

    expect(evento.ruta).toBe('/api/v1/clientes');
    expect(evento.ruta).not.toContain('1710034065');
    expect(evento.ruta).not.toContain('?');
  });
});

describe('EventosSeguridadService (HT-07)', () => {
  it('escribe log estructurado en pino e incrementa oasis_eventos_seguridad_total en Prometheus', async () => {
    const logger = {
      setContext: jest.fn(),
      warn: jest.fn(),
      info: jest.fn(),
    } as unknown as jest.Mocked<PinoLogger>;
    const metrics = new MetricsService('oasis-api');
    const servicio = new EventosSeguridadService(logger, metrics);

    servicio.registrar({
      tipo: 'PROHIBIDO',
      requestId: 'req-789',
      ruta: '/api/v1/usuarios',
      metodo: 'GET',
      usuarioId: 'u-op',
      ip: '190.152.10.99',
    });

    expect(logger.warn).toHaveBeenCalledWith(
      {
        evento: 'seguridad',
        tipo: 'PROHIBIDO',
        requestId: 'req-789',
        ruta: '/api/v1/usuarios',
        metodo: 'GET',
        usuarioId: 'u-op',
        ipRed: '190.152.10.0/24',
      },
      'Evento de seguridad',
    );

    const textoMetricas = await metrics.metricas();
    expect(textoMetricas).toContain(
      'oasis_eventos_seguridad_total{tipo="PROHIBIDO",app="oasis-api"} 1',
    );
  });
});

describe('redacción de pino (HT-07)', () => {
  it('incluye req.body.token en las rutas redactadas', () => {
    expect(PINO_REDACT_PATHS).toContain('req.body.token');
    expect(PINO_REDACT_PATHS).toContain('req.headers.authorization');
    expect(PINO_REDACT_PATHS).toContain('req.headers.cookie');
  });
});
