import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

/**
 * HU-57 (Ola I5): buscador global de clientes, pólizas y recibos. ADMIN y OPERADOR ven todo; el
 * CLIENTE solo lo suyo (RN-07). Máximo cuatro resultados por grupo y búsqueda sin tildes.
 */
describe('Búsqueda global (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let tokenCliente: string;
  let contadorIp = 0;
  const sufijo = Date.now();

  function ip(): string {
    contadorIp += 1;
    return `198.20.1.${(contadorIp % 250) + 1}`;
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

  /** Cinco clientes con «Pérez» con tilde; se buscan sin tilde para probar la normalización. */
  async function crearClientes(): Promise<string[]> {
    const ids: string[] = [];
    for (let indice = 0; indice < 5; indice += 1) {
      const respuesta = await como(tokenAdmin, 'post', '/api/v1/clientes')
        .send({
          tipoIdentificacion: 'CEDULA',
          identificacion: cedulaValida(sufijo + 100 + indice),
          nombres: `Búsqueda ${indice}`,
          apellidos: `Pérez ${sufijo}`,
          email: `busqueda.${sufijo}.${indice}@example.com`,
        })
        .expect(201);
      ids.push(respuesta.body.id as string);
    }
    return ids;
  }

  /** Una póliza y su recibo para que el término encuentre los tres grupos. */
  async function crearPolizaYRecibo(
    clienteId: string,
  ): Promise<{ numero: string; reciboId: string }> {
    const aseguradora = await prisma.aseguradora.findFirstOrThrow();
    const ramo = await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VIDA' } });
    const poliza = await como(tokenAdmin, 'post', '/api/v1/polizas')
      .send({
        clienteId,
        aseguradoraId: aseguradora.id,
        ramoId: ramo.id,
        primaTotal: '250.00',
        fechaInicio: '2026-01-01',
        fechaFin: '2027-12-31',
      })
      .expect(201);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId: poliza.body.id,
        monto: '100.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `E2E-BUSQ-${randomUUID()}`,
      })
      .expect(201);
    const validado = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pago.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    return {
      numero: poliza.body.numero as string,
      reciboId: validado.body.recibo.id as string,
    };
  }

  let clientesIds: string[];
  let poliza: { numero: string; reciboId: string };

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
    tokenCliente = await login('cliente@oasis.com', 'Cliente.Oasis1');

    clientesIds = await crearClientes();
    poliza = await crearPolizaYRecibo(clientesIds[0]);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('el ADMIN encuentra sin tildes y agrupa clientes, pólizas y recibos con hasta cuatro por grupo', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      `/api/v1/busqueda?q=${encodeURIComponent(`perez ${sufijo}`)}`,
    ).expect(200);

    expect(respuesta.body.clientes).toHaveLength(4);
    expect(respuesta.body.clientes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: expect.any(String),
          titulo: expect.stringContaining('Pérez'),
          subtitulo: expect.stringMatching(/^\d{10}$/),
          ruta: expect.stringMatching(/^\/clientes\//),
        }),
      ]),
    );
    expect(respuesta.body.polizas).toHaveLength(1);
    expect(respuesta.body.polizas[0]).toMatchObject({
      titulo: poliza.numero,
      ruta: `/polizas/${(respuesta.body.polizas[0] as { id: string }).id}`,
    });
    expect(respuesta.body.recibos).toHaveLength(1);
    expect(respuesta.body.recibos[0]).toMatchObject({
      id: poliza.reciboId,
      ruta: `/recibos/${poliza.reciboId}`,
    });
  });

  it('el OPERADOR también ve todos los grupos', async () => {
    const respuesta = await como(
      tokenOperador,
      'get',
      `/api/v1/busqueda?q=${encodeURIComponent(`perez ${sufijo}`)}`,
    ).expect(200);

    expect(respuesta.body.clientes).toHaveLength(4);
    expect(respuesta.body.polizas).toHaveLength(1);
    expect(respuesta.body.recibos).toHaveLength(1);
  });

  it('el CLIENTE no ve clientes, pólizas ni recibos ajenos (RN-07)', async () => {
    const respuesta = await como(
      tokenCliente,
      'get',
      `/api/v1/busqueda?q=${encodeURIComponent(`perez ${sufijo}`)}`,
    ).expect(200);

    expect(respuesta.body).toEqual({ clientes: [], polizas: [], recibos: [] });
  });

  it('el CLIENTE sí encuentra su propia póliza por número', async () => {
    const propias = await como(tokenCliente, 'get', '/api/v1/mis-polizas?page=1&pageSize=1').expect(
      200,
    );
    const numero = (propias.body.data as Array<{ numero: string }>)[0].numero;

    const respuesta = await como(
      tokenCliente,
      'get',
      `/api/v1/busqueda?q=${encodeURIComponent(numero)}`,
    ).expect(200);

    expect(respuesta.body.polizas.length).toBeGreaterThanOrEqual(1);
    expect(respuesta.body.polizas.map((fila: { titulo: string }) => fila.titulo)).toContain(numero);
    expect(respuesta.body.polizas.length).toBeLessThanOrEqual(4);
  });

  it('un término vacío o demasiado largo responde 400', async () => {
    await como(tokenAdmin, 'get', '/api/v1/busqueda?q=').expect(400);
    await como(tokenAdmin, 'get', `/api/v1/busqueda?q=${'a'.repeat(101)}`).expect(400);
  });
});
