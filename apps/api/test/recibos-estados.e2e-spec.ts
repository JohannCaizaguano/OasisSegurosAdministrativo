import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import { randomBytes } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { crearPolizaDePrueba } from './polizas-de-prueba';

/**
 * I-4 de la revisión (Ola I5): `GET /recibos?estados=` devuelve la vista «En proceso» (ENVIADO +
 * PENDIENTE_ANCLAJE) y su total coincide con la cifra del panel. `?estado=` sigue funcionando.
 */
describe('Recibos por varios estados (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let clienteId: string;
  let reciboPendienteId: string;
  let reciboEnviadoId: string;
  let contadorIp = 0;

  function ip(): string {
    contadorIp += 1;
    return `198.20.6.${(contadorIp % 250) + 1}`;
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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    tokenAdmin = await login('admin@oasis.com', 'Admin.Oasis1');
    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');
    const cuenta = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'cliente@oasis.com' },
      select: { clienteId: true },
    });
    clienteId = cuenta.clienteId as string;

    // Sin worker en esta suite, el recibo validado se queda PENDIENTE_ANCLAJE.
    const polizaId = await crearPolizaDePrueba(prisma);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId,
        monto: '120.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `E2E-ESTADOS-${randomBytes(6).toString('hex')}`,
      })
      .expect(201);
    const validado = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    reciboPendienteId = validado.body.recibo.id as string;

    // El mismo recibo pasado a ENVIADO: la vista «En proceso» debe traer los dos estados.
    reciboEnviadoId = reciboPendienteId;
    await prisma.recibo.update({
      where: { id: reciboPendienteId },
      data: {
        estado: 'ENVIADO',
        enviadoEn: new Date(),
        txHash: `0x${randomBytes(32).toString('hex')}`,
      },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('devuelve ENVIADO y PENDIENTE_ANCLAJE juntos y la cifra «En proceso» coincide', async () => {
    // Un segundo recibo, ahora PENDIENTE_ANCLAJE, para tener los dos estados en la misma vista.
    const polizaId = await crearPolizaDePrueba(prisma);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId,
        monto: '50.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `E2E-ESTADOS-${randomBytes(6).toString('hex')}`,
      })
      .expect(201);
    const validado = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    reciboPendienteId = validado.body.recibo.id as string;

    const lista = await como(
      tokenAdmin,
      'get',
      '/api/v1/recibos?estados=ENVIADO,PENDIENTE_ANCLAJE&page=1&pageSize=100&clienteId=' +
        clienteId,
    ).expect(200);

    const filas = lista.body.data as Array<{ id: string; estado: string }>;
    expect(filas.map((fila) => fila.id)).toEqual(
      expect.arrayContaining([reciboPendienteId, reciboEnviadoId]),
    );
    for (const fila of filas) {
      expect(['ENVIADO', 'PENDIENTE_ANCLAJE']).toContain(fila.estado);
    }

    const panel = await como(tokenAdmin, 'get', '/api/v1/indicadores').expect(200);
    const global = await como(
      tokenAdmin,
      'get',
      '/api/v1/recibos?estados=ENVIADO,PENDIENTE_ANCLAJE&page=1&pageSize=1',
    ).expect(200);

    expect(global.body.meta.total).toBe(panel.body.recibos.enProceso);
  });

  it('un solo estado sigue funcionando con ?estado=', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      '/api/v1/recibos?estado=ANCLADO&page=1&pageSize=20',
    ).expect(200);

    const filas = respuesta.body.data as Array<{ estado: string }>;
    expect(filas.length).toBeGreaterThan(0);
    for (const fila of filas) {
      expect(fila.estado).toBe('ANCLADO');
    }
  });

  it('un estado desconocido en la vista conjunta responde 400', async () => {
    await como(tokenAdmin, 'get', '/api/v1/recibos?estados=ANCLADO,NO_EXISTE').expect(400);
  });
});
