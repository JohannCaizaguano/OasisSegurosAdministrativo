import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type Redis from 'ioredis';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.module';

/**
 * HU-56 (Ola I6): estado de los servicios y tareas para el ADMIN, y ejecución manual de una tarea
 * que deja rastro en la bitácora como EJECUTAR/TareaSistema. `recordatorio-cuotas` no es ejecutable.
 */
describe('Estado del sistema y ejecución de tareas (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: Redis;
  let tokenAdmin: string;
  let tokenOperador: string;
  let tokenCliente: string;
  let contadorIp = 0;

  function ip(): string {
    contadorIp += 1;
    return `198.20.2.${(contadorIp % 250) + 1}`;
  }

  function como(token: string, metodo: 'get' | 'post', ruta: string) {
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

  interface TareaEstado {
    nombre: string;
    horario: string;
    ejecutable: boolean;
    motivoNoEjecutable: string | null;
    estado: string;
  }

  interface ServicioEstado {
    nombre: string;
    estado: string;
    latenciaMs: number | null;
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
    tokenCliente = await login('cliente@oasis.com', 'Cliente.Oasis1');
  });

  afterAll(async () => {
    // La solicitud de ejecución que dejó la prueba no debe correr en el worker de otra suite.
    await redis?.lrem('sistema:tareas:solicitadas', 0, 'vencimiento-cuotas');
    await app?.close();
  });

  it('el ADMIN consulta los servicios y las tareas, cada una con su ejecutable y motivo', async () => {
    const respuesta = await como(tokenAdmin, 'get', '/api/v1/sistema/estado').expect(200);

    const servicios = respuesta.body.servicios as ServicioEstado[];
    expect(servicios.map((servicio) => servicio.nombre)).toEqual([
      'API',
      'PostgreSQL',
      'Redis',
      'Worker',
      'Red',
    ]);
    expect(servicios[0].estado).toBe('OK');
    expect(servicios[0].latenciaMs).toEqual(expect.any(Number));

    const tareas = respuesta.body.tareas as TareaEstado[];
    expect(tareas).toHaveLength(5);
    for (const tarea of tareas) {
      expect(typeof tarea.ejecutable).toBe('boolean');
      expect(
        tarea.motivoNoEjecutable === null || typeof tarea.motivoNoEjecutable === 'string',
      ).toBe(true);
      expect(['OK', 'ERROR', 'SIN_EJECUCION']).toContain(tarea.estado);
    }

    const recordatorio = tareas.find((tarea) => tarea.nombre === 'recordatorio-cuotas');
    expect(recordatorio).toMatchObject({
      ejecutable: false,
      motivoNoEjecutable: expect.stringContaining('solo corre en su horario'),
    });
    const vencimiento = tareas.find((tarea) => tarea.nombre === 'vencimiento-cuotas');
    expect(vencimiento).toMatchObject({ ejecutable: true, motivoNoEjecutable: null });
  });

  it('el OPERADOR y el CLIENTE no ven el estado del sistema', async () => {
    await como(tokenOperador, 'get', '/api/v1/sistema/estado').expect(403);
    await como(tokenCliente, 'get', '/api/v1/sistema/estado').expect(403);
    await como(tokenOperador, 'post', '/api/v1/sistema/tareas/vencimiento-cuotas/ejecutar').expect(
      403,
    );
    await como(tokenCliente, 'post', '/api/v1/sistema/tareas/vencimiento-cuotas/ejecutar').expect(
      403,
    );
  });

  it('el ADMIN ejecuta una tarea ejecutable: 202 y bitácora EJECUTAR/TareaSistema', async () => {
    const respuesta = await como(
      tokenAdmin,
      'post',
      '/api/v1/sistema/tareas/vencimiento-cuotas/ejecutar',
    ).expect(202);

    expect(respuesta.body).toEqual({
      id: 'vencimiento-cuotas',
      nombre: 'vencimiento-cuotas',
      solicitada: true,
    });

    const fila = await prisma.bitacoraAuditoria.findFirstOrThrow({
      where: { accion: 'EJECUTAR', entidad: 'TareaSistema', entidadId: 'vencimiento-cuotas' },
      orderBy: { creadoEn: 'desc' },
    });
    expect(fila.detalle).toMatchObject({
      metodo: 'POST',
      ruta: '/api/v1/sistema/tareas/:nombre/ejecutar',
    });
  });

  it('recordatorio-cuotas no se ejecuta a mano: 409 TAREA_NO_EJECUTABLE', async () => {
    const respuesta = await como(
      tokenAdmin,
      'post',
      '/api/v1/sistema/tareas/recordatorio-cuotas/ejecutar',
    ).expect(409);

    expect(respuesta.body.details.motivo).toBe('TAREA_NO_EJECUTABLE');
    expect(typeof respuesta.body.details.detalle).toBe('string');
  });

  it('una tarea desconocida responde 404', async () => {
    await como(tokenAdmin, 'post', '/api/v1/sistema/tareas/no-existe/ejecutar').expect(404);
  });
});
