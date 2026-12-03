import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';
import { crearPolizaDePrueba } from './polizas-de-prueba';

const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

/**
 * HU-29 y D19: el CLIENTE solo ve sus datos. Cambiar el identificador de la URL por el de otro
 * cliente devuelve 404 en pólizas, pagos, recibos y el imprimible, sin revelar que existen.
 */
describe('Portal del cliente: IDOR (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenOperador: string;
  let tokenDueno: string;
  let tokenOtro: string;
  let contadorIp = 0;
  const sufijo = Date.now();
  let ajeno: Datos;
  let propio: Datos;

  function ip(): string {
    contadorIp += 1;
    return `198.19.3.${(contadorIp % 250) + 1}`;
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

  interface Datos {
    polizaId: string;
    pagoId: string;
    reciboId: string;
    codigo: string;
  }

  async function crearDatos(clienteId: string): Promise<Datos> {
    const aseguradora = await prisma.aseguradora.findFirstOrThrow();
    const ramo = await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VEHICULOS' } });
    const poliza = await como(tokenOperador, 'post', '/api/v1/polizas')
      .send({
        numero: `POL-IDOR-${randomUUID().slice(0, 8)}`,
        clienteId,
        aseguradoraId: aseguradora.id,
        ramoId: ramo.id,
        primaTotal: '400.00',
        fechaInicio: '2026-01-01',
        fechaFin: '2027-12-31',
      })
      .expect(201);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId: poliza.body.id,
        monto: '80.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `IDOR-${randomUUID()}`,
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
      polizaId: poliza.body.id as string,
      pagoId: pago.body.id as string,
      reciboId: validado.body.recibo.id as string,
      codigo: validado.body.recibo.codigo as string,
    };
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
    tokenDueno = await login('cliente@oasis.com', 'Cliente.Oasis1');

    // Datos del cliente del seed: la víctima del intento de IDOR.
    const polizaSeed = await crearPolizaDePrueba(prisma);
    const pagoSeed = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId: polizaSeed,
        monto: '70.00',
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `IDOR-SEED-${randomUUID()}`,
      })
      .expect(201);
    const validadoSeed = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pagoSeed.body.id as string}/validar`,
    )
      .send({ confirmado: true })
      .expect(200);
    ajeno = {
      polizaId: polizaSeed,
      pagoId: pagoSeed.body.id as string,
      reciboId: validadoSeed.body.recibo.id as string,
      codigo: validadoSeed.body.recibo.codigo as string,
    };

    // El otro cliente, con su propio usuario y sus propios datos.
    const clienteOtro = await como(tokenOperador, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + 800),
        nombres: 'Otro',
        apellidos: `Portal ${sufijo}`,
        email: `portal.idor.${sufijo}@example.com`,
      })
      .expect(201);
    const usuario = await prisma.usuario.create({
      data: {
        email: `portal.idor.usuario.${sufijo}@example.com`,
        passwordHash: await hash('Portal.Oasis1'),
        nombre: 'Otro Portal',
        rol: 'CLIENTE',
        clienteId: clienteOtro.body.id as string,
        politicaVersion: '1.0',
        politicaAceptadaEn: new Date(),
      },
    });
    tokenOtro = await login(usuario.email, 'Portal.Oasis1');
    propio = await crearDatos(clienteOtro.body.id as string);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('1. el dueño ve sus póliza, pago, recibo e imprimible → 200', async () => {
    const poliza = await como(tokenDueno, 'get', `/api/v1/mis-polizas/${ajeno.polizaId}`).expect(
      200,
    );
    expect(poliza.body.id).toBe(ajeno.polizaId);

    const pago = await como(tokenDueno, 'get', `/api/v1/mis-pagos/${ajeno.pagoId}`).expect(200);
    expect(pago.body.id).toBe(ajeno.pagoId);

    const recibo = await como(tokenDueno, 'get', `/api/v1/mis-recibos/${ajeno.reciboId}`).expect(
      200,
    );
    expect(recibo.body.codigo).toBe(ajeno.codigo);

    await como(tokenDueno, 'get', `/api/v1/mis-recibos/${ajeno.reciboId}/imprimible`).expect(200);
  });

  it('2. el otro CLIENTE recibe 404 en la póliza, el pago, el recibo y el imprimible ajenos (D19)', async () => {
    const rutas = [
      `/api/v1/mis-polizas/${ajeno.polizaId}`,
      `/api/v1/mis-pagos/${ajeno.pagoId}`,
      `/api/v1/mis-recibos/${ajeno.reciboId}`,
      `/api/v1/mis-recibos/${ajeno.reciboId}/imprimible`,
    ];
    for (const ruta of rutas) {
      const respuesta = await como(tokenOtro, 'get', ruta).expect(404);
      expect(respuesta.body.code).toBe('NO_ENCONTRADO');
    }
  });

  it('3. lo ajeno responde igual que un identificador inexistente (D19)', async () => {
    const ajenoRespuesta = await como(
      tokenOtro,
      'get',
      `/api/v1/mis-polizas/${ajeno.polizaId}`,
    ).expect(404);
    const inexistente = await como(
      tokenOtro,
      'get',
      `/api/v1/mis-polizas/${ID_INEXISTENTE}`,
    ).expect(404);

    expect(ajenoRespuesta.body.code).toBe(inexistente.body.code);
    expect(ajenoRespuesta.body.code).toBe('NO_ENCONTRADO');
    expect(Object.keys(ajenoRespuesta.body).sort()).toEqual(Object.keys(inexistente.body).sort());
  });

  it('4. el listado del otro CLIENTE no incluye los datos ajenos', async () => {
    const polizas = await como(tokenOtro, 'get', '/api/v1/mis-polizas?page=1&pageSize=100').expect(
      200,
    );
    const ids = (polizas.body.data as Array<{ id: string }>).map((fila) => fila.id);
    expect(ids).toContain(propio.polizaId);
    expect(ids).not.toContain(ajeno.polizaId);

    const recibos = await como(tokenOtro, 'get', '/api/v1/mis-recibos?page=1&pageSize=100').expect(
      200,
    );
    const codigos = (recibos.body.data as Array<{ codigo: string }>).map((fila) => fila.codigo);
    expect(codigos).toContain(propio.codigo);
    expect(codigos).not.toContain(ajeno.codigo);
  });
});
