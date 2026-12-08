import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { crearPolizaDePrueba } from './polizas-de-prueba';

/**
 * Regresión de contrato (Ola I6): el pago que ve el CLIENTE en `/mis-pagos` no lleva la `nota`
 * interna del personal. El personal sí la ve en `GET /pagos/:id`.
 */
describe('La nota interna no llega al CLIENTE en /mis-pagos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenOperador: string;
  let tokenCliente: string;
  let pagoId: string;
  let contadorIp = 0;
  const sufijo = Date.now();

  function ip(): string {
    contadorIp += 1;
    return `198.20.8.${(contadorIp % 250) + 1}`;
  }

  function como(token: string, metodo: 'get' | 'post' | 'patch', ruta: string) {
    return request(app.getHttpServer())
      [metodo](ruta)
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${token}`);
  }

  async function login(email: string, password: string): Promise<string> {
    const respuesta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email, password })
      .expect(200);
    return respuesta.body.accessToken as string;
  }

  const nota = `Nota interna del personal ${sufijo}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');
    tokenCliente = await login('cliente@oasis.com', 'Cliente.Oasis1');

    // Póliza propia del cliente del seed (D22): RN-02 no agota el saldo de las del seed.
    const polizaId = await crearPolizaDePrueba(prisma);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId,
        monto: '100.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `E2E-NOTA-${randomUUID()}`,
      })
      .expect(201);
    pagoId = pago.body.id as string;

    await como(tokenOperador, 'patch', `/api/v1/pagos/${pagoId}`).send({ nota }).expect(200);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('el personal sí ve la nota en el detalle del pago', async () => {
    const detalle = await como(tokenOperador, 'get', `/api/v1/pagos/${pagoId}`).expect(200);
    expect(detalle.body.nota).toBe(nota);
  });

  it('el listado /mis-pagos del CLIENTE no entrega la nota', async () => {
    const pagina = await como(tokenCliente, 'get', '/api/v1/mis-pagos?page=1&pageSize=100').expect(
      200,
    );
    const filas = pagina.body.data as Array<Record<string, unknown>>;
    const fila = filas.find((pago) => pago.id === pagoId);
    expect(fila).toBeDefined();
    expect(fila).not.toHaveProperty('nota');
    expect(JSON.stringify(fila)).not.toContain(nota);
  });

  it('el detalle /mis-pagos/:id del CLIENTE no entrega la nota', async () => {
    const detalle = await como(tokenCliente, 'get', `/api/v1/mis-pagos/${pagoId}`).expect(200);

    expect(detalle.body).not.toHaveProperty('nota');
    expect(JSON.stringify(detalle.body)).not.toContain(nota);
    expect(detalle.body.id).toBe(pagoId);
  });
});
