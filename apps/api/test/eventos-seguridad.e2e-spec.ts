import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import type { TipoEventoSeguridad } from '../src/common/seguridad/eventos-seguridad';

function leerContadorSeguridad(textoMetrics: string, tipo: TipoEventoSeguridad): number {
  const patron = new RegExp(
    `^oasis_eventos_seguridad_total\\{[^}]*tipo="${tipo}"[^}]*\\}\\s+(\\d+(?:\\.\\d+)?)$`,
    'm',
  );
  const coincidencia = textoMetrics.match(patron);
  return coincidencia ? Number(coincidencia[1]) : 0;
}

/**
 * E2E de HT-07 (eventos de seguridad y métrica Prometheus): verifica que login fallido, 401, 403
 * y 429 incrementan `oasis_eventos_seguridad_total{tipo}` en `/metrics`.
 */
describe('Eventos de seguridad y métricas HT-07 (e2e)', () => {
  let app: NestExpressApplication;
  let tokenOperador: string;
  let contadorIp = 0;

  function ip(): string {
    contadorIp += 1;
    return `198.18.7.${(contadorIp % 250) + 1}`;
  }

  async function obtenerMetrics(): Promise<string> {
    const respuesta = await request(app.getHttpServer())
      .get('/metrics')
      .set('X-Forwarded-For', ip())
      .expect(200);
    return respuesta.text;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: 'operador@oasis.com', password: 'Operador.Oasis1' })
      .expect(200);
    tokenOperador = login.body.accessToken as string;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('incrementa LOGIN_FALLIDO, NO_AUTENTICADO, PROHIBIDO y LIMITE en oasis_eventos_seguridad_total (HT-07)', async () => {
    const antes = await obtenerMetrics();
    const loginFallidoAntes = leerContadorSeguridad(antes, 'LOGIN_FALLIDO');
    const noAutenticadoAntes = leerContadorSeguridad(antes, 'NO_AUTENTICADO');
    const prohibidoAntes = leerContadorSeguridad(antes, 'PROHIBIDO');
    const limiteAntes = leerContadorSeguridad(antes, 'LIMITE');

    // 1. Login fallido (401 en /auth/login → LOGIN_FALLIDO, sin duplicar NO_AUTENTICADO).
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: 'operador@oasis.com', password: 'Clave.Incorrecta1' })
      .expect(401);

    // 2. Petición sin token (401 → NO_AUTENTICADO).
    await request(app.getHttpServer())
      .get('/api/v1/clientes')
      .set('X-Forwarded-For', ip())
      .expect(401);

    // 3. Rol sin permiso (403 → PROHIBIDO).
    await request(app.getHttpServer())
      .get('/api/v1/usuarios/clientes')
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${tokenOperador}`)
      .expect(403);

    // 4. Exceso de límite sobre /auth/login desde la misma IP (429 → LIMITE).
    const ipLimite = '198.18.77.77';
    let alcanzo429 = false;
    for (let intento = 0; intento < 15; intento += 1) {
      const respuesta = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ipLimite)
        .send({ email: 'operador@oasis.com', password: 'Clave.Incorrecta1' });
      if (respuesta.status === 429) {
        alcanzo429 = true;
        break;
      }
    }
    expect(alcanzo429).toBe(true);

    const despues = await obtenerMetrics();
    expect(leerContadorSeguridad(despues, 'LOGIN_FALLIDO')).toBeGreaterThanOrEqual(
      loginFallidoAntes + 1,
    );
    expect(leerContadorSeguridad(despues, 'NO_AUTENTICADO')).toBe(noAutenticadoAntes + 1);
    expect(leerContadorSeguridad(despues, 'PROHIBIDO')).toBe(prohibidoAntes + 1);
    expect(leerContadorSeguridad(despues, 'LIMITE')).toBeGreaterThanOrEqual(limiteAntes + 1);
  });
});
