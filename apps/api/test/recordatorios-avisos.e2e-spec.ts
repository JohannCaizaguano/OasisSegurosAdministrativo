import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getQueueToken } from '@nestjs/bullmq';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import type { Queue } from 'bullmq';
import cookieParser from 'cookie-parser';
import type Redis from 'ioredis';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import {
  COLA_ANCLAJE_RECIBOS,
  JOB_ANCLAR_RECIBO,
} from '../src/infrastructure/queue/queue.constants';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.module';
import {
  AVISOS_PERSONAL,
  type AvisosPersonalPort,
} from '../src/modules/notificaciones/application/ports/avisos-personal.port';
import { EnviarRecordatoriosCuotasUseCase } from '../src/modules/polizas/application/use-cases/enviar-recordatorios-cuotas.use-case';
import { WorkerModule } from '../src/worker.module';
import { limpiarCola } from './colas';
import { cedulaValida } from './identificaciones';
import { esperarCorreo, limpiarMailpit, mensajes, paraConAsunto } from './mailpit';

const HASH_CERO = `0x${'0'.repeat(64)}`;
const ADMIN = 'admin@oasis.com';

function sumarDias(fechaIso: string, dias: number): string {
  const fecha = new Date(`${fechaIso}T00:00:00.000Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/**
 * HU-40 y HU-79 (Ola I6): recordatorio de cuota 5 días antes con deduplicación, aviso al personal
 * cuando un recibo agota sus intentos y aviso de saldo bajo con cooldown, verificados en Mailpit.
 */
describe('Recordatorios y avisos al personal (e2e)', () => {
  let app: NestExpressApplication;
  let worker: INestApplicationContext;
  let prisma: PrismaService;
  let redis: Redis;
  let tokenAdmin: string;
  let tokenOperador: string;
  let contadorIp = 0;
  const sufijo = Date.now();

  let emailCliente: string;
  let polizaId: string;
  let numeroPoliza: string;
  let reciboId: string;

  function ip(): string {
    contadorIp += 1;
    return `198.20.7.${(contadorIp % 250) + 1}`;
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

  async function crearClienteYPoliza(): Promise<void> {
    const creada = await como(tokenAdmin, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + 400),
        nombres: 'Aviso',
        apellidos: `Recordatorio ${sufijo}`,
        email: `recordatorio.${sufijo}@example.com`,
      })
      .expect(201);
    emailCliente = creada.body.email as string;

    const aseguradora = await prisma.aseguradora.findFirstOrThrow();
    const ramo = await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VIDA' } });
    const hoy = fechaEnGuayaquil(new Date());
    const poliza = await como(tokenAdmin, 'post', '/api/v1/polizas')
      .send({
        clienteId: creada.body.id,
        aseguradoraId: aseguradora.id,
        ramoId: ramo.id,
        primaTotal: '100.00',
        // La cuota única nace con el vencimiento de la póliza: cinco días desde hoy (HU-40).
        fechaInicio: sumarDias(hoy, 5),
        fechaFin: sumarDias(hoy, 365),
      })
      .expect(201);
    polizaId = poliza.body.id as string;
    numeroPoliza = poliza.body.numero as string;
  }

  async function crearReciboPendiente(): Promise<void> {
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId,
        monto: '10.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `E2E-AVISO-${randomUUID()}`,
      })
      .expect(201);
    const validado = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    reciboId = validado.body.recibo.id as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get<Redis>(REDIS_CLIENT, { strict: false });

    tokenAdmin = await login('admin@oasis.com', 'Admin.Oasis1');
    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');
    await crearClienteYPoliza();
    await crearReciboPendiente();

    // El cooldown del saldo bajo dura 6 h: se libera para que la corrida de hoy pueda avisar.
    await redis.del('aviso-personal:saldo-bajo:operadora');
    await limpiarCola(redis, 'anclaje-recibos');
    await limpiarCola(redis, 'notificaciones');
    await limpiarMailpit();

    // El operador local de Hardhat tiene 10 000 POL: el umbral alto fuerza el aviso de saldo bajo.
    process.env.UMBRAL_SALDO_OPERADORA_POL = '20000';
    worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
  });

  afterAll(async () => {
    delete process.env.UMBRAL_SALDO_OPERADORA_POL;
    await redis?.del('aviso-personal:saldo-bajo:operadora');
    await worker?.close();
    // La prueba encola un anclaje fallido y correos: no deben quedar para la siguiente suite.
    const claves = [
      ...(await redis.keys('bull:anclaje-recibos:*')),
      ...(await redis.keys('bull:notificaciones:*')),
    ];
    if (claves.length > 0) {
      await redis.del(...claves);
    }
    await app?.close();
  });

  it('el saldo bajo avisa a los ADMIN una sola vez por el cooldown de 6 h', async () => {
    const { mensaje } = await esperarCorreo(
      paraConAsunto(ADMIN, 'Saldo bajo en la cuenta de anclaje'),
    );
    expect(mensaje.To.some((destino) => destino.Address === ADMIN)).toBe(true);

    const antes = (await mensajes()).filter(
      (correo) =>
        correo.Subject === 'Saldo bajo en la cuenta de anclaje' &&
        correo.To.some((destino) => destino.Address === ADMIN),
    ).length;

    const avisos = worker.get<AvisosPersonalPort>(AVISOS_PERSONAL);
    const enviados = await avisos.notificar({
      tipo: 'saldo-bajo',
      clave: 'operadora',
      asunto: 'Saldo bajo en la cuenta de anclaje',
      titulo: 'La cuenta operadora está bajo el umbral',
      mensaje: 'Aviso repetido de la prueba',
      enlace: '/admin?pestana=sistema',
    });
    expect(enviados).toBe(0);

    await esperar(1_500);
    const despues = (await mensajes()).filter(
      (correo) =>
        correo.Subject === 'Saldo bajo en la cuenta de anclaje' &&
        correo.To.some((destino) => destino.Address === ADMIN),
    ).length;
    expect(despues).toBe(antes);
  });

  it('el recordatorio llega 5 días antes y una segunda corrida no lo duplica', async () => {
    const recordatorios = worker.get(EnviarRecordatoriosCuotasUseCase);

    const primera = await recordatorios.ejecutar();
    expect(primera.fechaObjetivo).toBe(sumarDias(fechaEnGuayaquil(new Date()), 5));
    expect(primera.enviados).toBeGreaterThanOrEqual(1);

    const { cuerpo } = await esperarCorreo(paraConAsunto(emailCliente, numeroPoliza));
    expect(cuerpo.Text).toContain(numeroPoliza);
    expect(cuerpo.Text).toContain('vence pronto');

    const segunda = await recordatorios.ejecutar();
    expect(segunda.omitidos).toBeGreaterThanOrEqual(1);
    await esperar(1_500);

    const correos = (await mensajes()).filter(
      (correo) =>
        correo.To.some((destino) => destino.Address === emailCliente) &&
        correo.Subject.includes(numeroPoliza),
    );
    expect(correos).toHaveLength(1);
  });

  it('un anclaje fallido deja el recibo FALLIDO y avisa a los ADMIN', async () => {
    // El contrato rechaza el hash cero: el intento falla sin ensuciar la cadena.
    const previos = await prisma.recibo.findMany({
      where: { hashRecibo: HASH_CERO },
      select: { id: true },
    });
    for (const previo of previos) {
      await prisma.recibo.update({
        where: { id: previo.id },
        data: { hashRecibo: `0x${randomBytes(32).toString('hex')}` },
      });
    }
    await prisma.recibo.update({
      where: { id: reciboId },
      data: { hashRecibo: HASH_CERO },
    });

    const cola = worker.get<Queue>(getQueueToken(COLA_ANCLAJE_RECIBOS));
    await cola.add(
      JOB_ANCLAR_RECIBO,
      { reciboId },
      { attempts: 1, removeOnComplete: true, removeOnFail: true },
    );

    await esperarCorreo(paraConAsunto(ADMIN, 'anclaje fallido'), 60_000);

    const recibo = await prisma.recibo.findUniqueOrThrow({ where: { id: reciboId } });
    expect(recibo.estado).toBe('FALLIDO');
    expect(recibo.ultimoError).toBeTruthy();
  });
});
