import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import type Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.module';
import { WorkerModule } from '../src/worker.module';
import { limpiarCola } from './colas';
import { esperarCorreo, limpiarMailpit } from './mailpit';
import { crearPolizaDePrueba } from './polizas-de-prueba';

/**
 * HT-12 y HU-39/D16: validar y rechazar encolan `pago-validado` y `pago-rechazado`; el worker los
 * envía a Mailpit y la respuesta al operador llega antes que el correo.
 */
describe('Notificaciones por correo (e2e)', () => {
  let app: NestExpressApplication;
  let worker: INestApplicationContext;
  let prisma: PrismaService;
  let tokenOperador: string;
  let emailCliente: string;
  let contadorIp = 0;

  function ip(): string {
    contadorIp += 1;
    return `198.19.4.${(contadorIp % 250) + 1}`;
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

  async function registrarPago(polizaId: string) {
    return como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId,
        monto: '90.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `T21-NOTIF-${randomUUID()}`,
      })
      .expect(201);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');
    const cuenta = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'cliente@oasis.com' },
      include: { cliente: true },
    });
    emailCliente = cuenta.cliente?.email as string;

    // Las colas y la bandeja se limpian antes de arrancar el worker de la prueba.
    const redis = app.get<Redis>(REDIS_CLIENT, { strict: false });
    await limpiarCola(redis, 'anclaje-recibos');
    await limpiarCola(redis, 'notificaciones');
    await limpiarMailpit();
    worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
  });

  afterAll(async () => {
    await worker?.close();
    await app?.close();
  });

  it('1. validar encola pago-validado con el enlace de verificación (HU-39.1, D16)', async () => {
    const polizaId = await crearPolizaDePrueba(prisma);
    const numeroPoliza = (
      await prisma.poliza.findUniqueOrThrow({ where: { id: polizaId }, select: { numero: true } })
    ).numero;
    const pago = await registrarPago(polizaId);

    const respuesta = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    const recibidoEn = Date.now();
    const codigo = respuesta.body.recibo.codigo as string;

    const { mensaje, cuerpo } = await esperarCorreo(
      (fila) =>
        fila.To.some((destino) => destino.Address === emailCliente) &&
        fila.Subject.includes(numeroPoliza) &&
        fila.Subject.includes('validado'),
    );

    expect(cuerpo.Text).toContain(codigo);
    expect(cuerpo.Text).toContain(`http://localhost:5173/recibos/verificar/${codigo}`);
    expect(Date.parse(mensaje.Created)).toBeGreaterThan(recibidoEn);
  });

  it('2. rechazar encola pago-rechazado con el motivo (HU-39.2, D16)', async () => {
    const polizaId = await crearPolizaDePrueba(prisma);
    const numeroPoliza = (
      await prisma.poliza.findUniqueOrThrow({ where: { id: polizaId }, select: { numero: true } })
    ).numero;
    const pago = await registrarPago(polizaId);
    const motivo = 'La referencia no corresponde al pago';

    const respuesta = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/rechazar`,
    )
      .send({ confirmado: true, motivo })
      .expect(200);
    const recibidoEn = Date.now();

    const { mensaje, cuerpo } = await esperarCorreo(
      (fila) =>
        fila.To.some((destino) => destino.Address === emailCliente) &&
        fila.Subject.includes(numeroPoliza) &&
        fila.Subject.includes('rechazado'),
    );

    expect(respuesta.body.estado).toBe('RECHAZADO');
    expect(cuerpo.Text).toContain(motivo);
    expect(Date.parse(mensaje.Created)).toBeGreaterThan(recibidoEn);
  });
});
