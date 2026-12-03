import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import { registroRecibosAbi } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import type Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { keccak256, toHex, type PublicClient } from 'viem';

import { AppModule } from '../src/app.module';
import { PUBLIC_CLIENT } from '../src/infrastructure/blockchain/blockchain.constants';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.module';
import { WorkerModule } from '../src/worker.module';
import {
  CONFIG_CADENA,
  type ConfiguracionCadenaPort,
} from '../src/modules/recibos/application/ports/configuracion-cadena.port';
import { limpiarCola } from './colas';
import { crearPolizaDePrueba } from './polizas-de-prueba';

/**
 * HU-27 y D17/D18 de punta a punta: solo el ADMIN anula un recibo ANCLADO, con motivo; el pago
 * queda ANULADO, las cuotas se revierten, el saldo vuelve y el contrato recibe el `motivoHash`
 * guardado. Un PENDIENTE_ANCLAJE → 422.
 */
describe('Anulación de recibos (e2e)', () => {
  let app: NestExpressApplication;
  let worker: INestApplicationContext | undefined;
  let prisma: PrismaService;
  let redis: Redis;
  let publicClient: PublicClient;
  let cadena: ConfiguracionCadenaPort;
  let tokenAdmin: string;
  let tokenOperador: string;
  let adminId: string;
  let contadorIp = 0;
  const MOTIVO = 'Pago aplicado a la póliza equivocada';

  function ip(): string {
    contadorIp += 1;
    return `198.19.2.${(contadorIp % 250) + 1}`;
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

  async function emitirRecibo(): Promise<{
    reciboId: string;
    codigo: string;
    pagoId: string;
    polizaId: string;
    idOnchain: string;
  }> {
    const polizaId = await crearPolizaDePrueba(prisma);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId,
        monto: '100.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `T21-${randomUUID()}`,
      })
      .expect(201);
    const validado = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    const reciboId = validado.body.recibo.id as string;
    const enBase = await prisma.recibo.findUniqueOrThrow({ where: { id: reciboId } });
    return {
      reciboId,
      codigo: validado.body.recibo.codigo as string,
      pagoId: pago.body.id as string,
      polizaId,
      idOnchain: enBase.idOnchain,
    };
  }

  async function emitirAnclado(): Promise<{
    reciboId: string;
    codigo: string;
    pagoId: string;
    polizaId: string;
    idOnchain: string;
  }> {
    if (!worker) {
      await limpiarCola(redis, 'anclaje-recibos');
      await limpiarCola(redis, 'notificaciones');
      worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    }
    const recibo = await emitirRecibo();
    const limite = Date.now() + 150_000;
    while (Date.now() < limite) {
      const { estado } = await prisma.recibo.findUniqueOrThrow({ where: { id: recibo.reciboId } });
      if (estado === 'ANCLADO') return recibo;
      if (estado === 'FALLIDO') throw new Error(`El recibo ${recibo.codigo} quedó FALLIDO`);
      await new Promise((espera) => setTimeout(espera, 1_000));
    }
    throw new Error(`El recibo ${recibo.codigo} no se ancló a tiempo`);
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
    publicClient = app.get<PublicClient>(PUBLIC_CLIENT, { strict: false });
    cadena = app.get<ConfiguracionCadenaPort>(CONFIG_CADENA, { strict: false });

    tokenAdmin = await login('admin@oasis.com', 'Admin.Oasis1');
    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');
    adminId = (await prisma.usuario.findUniqueOrThrow({ where: { email: 'admin@oasis.com' } })).id;
  });

  afterAll(async () => {
    await worker?.close();
    await app?.close();
  });

  it('1. un recibo PENDIENTE_ANCLAJE → 422 RECIBO_NO_ANCLADO (HU-27.1, D17)', async () => {
    const recibo = await emitirRecibo();

    const respuesta = await como(tokenAdmin, 'post', `/api/v1/recibos/${recibo.reciboId}/anular`)
      .send({ confirmado: true, motivo: MOTIVO })
      .expect(422);

    expect(respuesta.body).toMatchObject({
      code: 'REGLA_NEGOCIO',
      details: { motivo: 'RECIBO_NO_ANCLADO' },
    });
  });

  it('2. sin motivo o sin confirmar → 400 VALIDACION (D17)', async () => {
    const recibo = await emitirRecibo();
    const ruta = `/api/v1/recibos/${recibo.reciboId}/anular`;

    await como(tokenAdmin, 'post', ruta).send({ confirmado: true }).expect(400);
    await como(tokenAdmin, 'post', ruta).send({ confirmado: false, motivo: MOTIVO }).expect(400);
    await como(tokenAdmin, 'post', ruta).send({ confirmado: true, motivo: 'corto' }).expect(400);
  });

  it('3. el OPERADOR no puede anular → 403 (HU-27.2, D17)', async () => {
    const recibo = await emitirRecibo();

    await como(tokenOperador, 'post', `/api/v1/recibos/${recibo.reciboId}/anular`)
      .send({ confirmado: true, motivo: MOTIVO })
      .expect(403);
  });

  it('4. anula un ANCLADO: pago ANULADO, cuotas revertidas y saldo recuperado (HU-27.3)', async () => {
    const recibo = await emitirAnclado();
    const antes = await como(tokenAdmin, 'get', `/api/v1/polizas/${recibo.polizaId}`).expect(200);

    const respuesta = await como(tokenAdmin, 'post', `/api/v1/recibos/${recibo.reciboId}/anular`)
      .send({ confirmado: true, motivo: MOTIVO })
      .expect(200);

    expect(respuesta.body).toMatchObject({
      id: recibo.reciboId,
      estado: 'ANULADO',
      motivoAnulacion: MOTIVO,
    });
    expect(respuesta.body.anuladoEn).toEqual(expect.any(String));
    expect(respuesta.body).not.toHaveProperty('motivoHash');

    const enBase = await prisma.recibo.findUniqueOrThrow({ where: { id: recibo.reciboId } });
    expect(enBase.motivoHash).toBe(keccak256(toHex(MOTIVO)));
    expect(enBase.anuladoPorId).toBe(adminId);

    const pago = await prisma.pago.findUniqueOrThrow({ where: { id: recibo.pagoId } });
    expect(pago.estado).toBe('ANULADO');

    const cuotas = await prisma.cuota.findMany({ where: { polizaId: recibo.polizaId } });
    expect(cuotas).toHaveLength(1);
    expect(cuotas[0]).toMatchObject({ estado: 'VENCIDA' });
    expect(cuotas[0]?.valorPagado.toString()).toBe('0');
    const aplicaciones = await prisma.aplicacionPago.findMany({
      where: { pagoId: recibo.pagoId },
    });
    expect(aplicaciones.every((fila) => fila.revertidaEn !== null)).toBe(true);

    expect(antes.body.saldo).toBe('900.00');
    const despues = await como(tokenAdmin, 'get', `/api/v1/polizas/${recibo.polizaId}`).expect(200);
    expect(despues.body.saldo).toBe('1000.00');

    // Un segundo intento ya no encuentra un recibo ANULADO que anular.
    const otraVez = await como(tokenAdmin, 'post', `/api/v1/recibos/${recibo.reciboId}/anular`)
      .send({ confirmado: true, motivo: MOTIVO })
      .expect(422);
    expect(otraVez.body.details.motivo).toBe('RECIBO_YA_ANULADO');
  });

  it('5. el contrato recibe el motivoHash guardado y la verificación responde ANULADO (D18)', async () => {
    const recibo = await emitirAnclado();
    await como(tokenAdmin, 'post', `/api/v1/recibos/${recibo.reciboId}/anular`)
      .send({ confirmado: true, motivo: MOTIVO })
      .expect(200);

    const enBase = await prisma.recibo.findUniqueOrThrow({ where: { id: recibo.reciboId } });
    const direccion = cadena.obtenerContractAddress() as `0x${string}`;
    const limite = Date.now() + 120_000;
    let motivoEnCadena: string | undefined;
    while (Date.now() < limite && !motivoEnCadena) {
      const eventos = await publicClient.getContractEvents({
        address: direccion,
        abi: registroRecibosAbi,
        eventName: 'ReciboAnulado',
        args: { idRecibo: recibo.idOnchain as `0x${string}` },
        fromBlock: 0n,
      });
      motivoEnCadena = eventos[0]?.args.motivoHash;
      if (!motivoEnCadena) await new Promise((espera) => setTimeout(espera, 1_000));
    }

    expect(motivoEnCadena).toBe(enBase.motivoHash);
    const verificacion = await como(
      tokenAdmin,
      'get',
      `/api/v1/recibos/${recibo.codigo}/verificacion`,
    ).expect(200);
    expect(verificacion.body.estado).toBe('ANULADO');
  });
});
