import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { limitesThrottle } from '../src/config/throttle';

async function crearInstanciaApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
  await app.init();
  return app;
}

/**
 * HT-08 (D6): los contadores de límite de tasa en `/auth/login` se almacenan en Redis y persisten
 * tras cerrar y levantar una nueva instancia de la aplicación NestJS sobre el mismo Redis.
 */
describe('Límites de tasa respaldados por Redis (e2e, HT-08 D6)', () => {
  let app1: NestExpressApplication | undefined;
  let app2: NestExpressApplication | undefined;

  afterAll(async () => {
    await app1?.close();
    await app2?.close();
  });

  it('persiste el contador de /auth/login en Redis tras reiniciar la instancia NestJS', async () => {
    const limite = limitesThrottle().login;
    const ipUnica = `198.51.100.${(Math.trunc(Date.now() / 1000) % 200) + 20}`;
    const credencialesInvalidas = {
      email: 'no-existe-throttle@example.com',
      password: 'Clave.Invalida1',
    };

    // Instancia 1: consumir (limite - 1) intentos desde la misma IP.
    app1 = await crearInstanciaApp();
    const intentosAntesDeReiniciar = Math.max(1, limite - 1);
    for (let i = 0; i < intentosAntesDeReiniciar; i += 1) {
      await request(app1.getHttpServer())
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ipUnica)
        .send(credencialesInvalidas)
        .expect(401);
    }

    // Cerrar la instancia 1 y levantar una instancia 2 completamente nueva sobre el mismo Redis.
    await app1.close();
    app1 = undefined;

    app2 = await crearInstanciaApp();

    // El último intento permitido del cupo aún responde 401.
    if (limite > 1) {
      await request(app2.getHttpServer())
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ipUnica)
        .send(credencialesInvalidas)
        .expect(401);
    }

    // El siguiente intento supera el límite aunque app2 solo haya visto 2 solicitudes -> 429.
    await request(app2.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ipUnica)
      .send(credencialesInvalidas)
      .expect(429);
  });
});
