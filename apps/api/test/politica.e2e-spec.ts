import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

interface ModuloPolitica {
  POLITICA_DATOS_VERSION: string;
}

/**
 * La constante vive compilada en `@oasis/shared`; la prueba sube la versión vigente en el módulo
 * hoja para simular una política nueva sin tocar el código de producto (D4, HU-33).
 */
function moduloPolitica(): ModuloPolitica {
  const requerir = createRequire(__filename);
  const raizCompartida = dirname(requerir.resolve('@oasis/shared'));
  return requerir(join(raizCompartida, 'constants/politica.js')) as ModuloPolitica;
}

/**
 * HU-33 y D4: el CLIENTE con la política pendiente solo puede autenticarse y aceptarla; aceptar la
 * vigente deja historial y tokens nuevos, una versión distinta es 422 y subir la versión obliga a
 * aceptar otra vez.
 */
describe('Política de tratamiento de datos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let contadorIp = 0;
  const sufijo = Date.now();
  const PASSWORD = 'Politica.Oasis1';
  const IP_POLITICA = '203.0.113.77';

  function ip(): string {
    contadorIp += 1;
    return `198.18.${Math.trunc(contadorIp / 250) % 250}.${(contadorIp % 250) + 1}`;
  }

  function como(token: string, metodo: 'get' | 'post', ruta: string) {
    return request(app.getHttpServer())
      [metodo](ruta)
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${token}`);
  }

  async function login(email: string, password: string) {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email, password })
      .expect(200);
  }

  let usuarioId: string;
  let tokenCliente: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    tokenAdmin = (await login('admin@oasis.com', 'Admin.Oasis1')).body.accessToken as string;

    const email = `politica.${sufijo}@example.com`;
    const cliente = await como(tokenAdmin, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + 500),
        nombres: 'Política',
        apellidos: `Datos ${sufijo}`,
        email,
      })
      .expect(201);
    const cuenta = await como(tokenAdmin, 'post', `/api/v1/clientes/${cliente.body.id}/cuenta`)
      .send({})
      .expect(201);
    usuarioId = cuenta.body.usuario.id as string;

    const ingreso = await login(email, cuenta.body.contrasenaTemporal as string);
    const cambio = await como(
      ingreso.body.accessToken as string,
      'post',
      '/api/v1/auth/cambiar-contrasena',
    )
      .send({ actual: cuenta.body.contrasenaTemporal, nueva: PASSWORD })
      .expect(200);
    tokenCliente = cambio.body.accessToken as string;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('1. con la política pendiente el portal → 403 POLITICA_PENDIENTE (HU-33.1, D4)', async () => {
    const respuesta = await como(tokenCliente, 'get', '/api/v1/mis-polizas').expect(403);

    expect(respuesta.body).toMatchObject({
      code: 'PROHIBIDO',
      details: { motivo: 'POLITICA_PENDIENTE' },
    });
  });

  it('2. una versión distinta de la vigente → 422 VERSION_POLITICA_INVALIDA (D4)', async () => {
    const respuesta = await como(tokenCliente, 'post', '/api/v1/politica/aceptar')
      .send({ version: '0.9' })
      .expect(422);

    expect(respuesta.body).toMatchObject({
      code: 'REGLA_NEGOCIO',
      details: { campo: 'version', motivo: 'VERSION_POLITICA_INVALIDA' },
    });
  });

  it('3. aceptar la vigente registra el historial, la fecha y devuelve tokens (HU-33.2, HU-33.3)', async () => {
    const respuesta = await como(tokenCliente, 'post', '/api/v1/politica/aceptar')
      .set('X-Forwarded-For', IP_POLITICA)
      .send({ version: '1.0' })
      .expect(200);
    const tokenNuevo = respuesta.body.accessToken as string;

    expect(respuesta.body.usuario).toMatchObject({ id: usuarioId, rol: 'CLIENTE' });
    expect(tokenNuevo).not.toBe(tokenCliente);

    const historial = await prisma.aceptacionPolitica.findMany({ where: { usuarioId } });
    expect(historial).toHaveLength(1);
    expect(historial[0]).toMatchObject({ version: '1.0', ip: IP_POLITICA });

    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    expect(usuario.politicaVersion).toBe('1.0');
    expect(usuario.politicaAceptadaEn).not.toBeNull();

    const me = await como(tokenNuevo, 'get', '/api/v1/auth/me').expect(200);
    expect(me.body.politicaPendiente).toBe(false);
    expect(me.body.politicaAceptadaEn).not.toBeNull();
    await como(tokenNuevo, 'get', '/api/v1/mis-polizas').expect(200);
  });

  it('4. al subir la versión vigente se exige aceptar de nuevo (D4)', async () => {
    const politica = moduloPolitica();
    const original = politica.POLITICA_DATOS_VERSION;
    const email = (await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } })).email;

    try {
      politica.POLITICA_DATOS_VERSION = '1.1';
      const ingreso = await login(email, PASSWORD);
      const tokenViejo = ingreso.body.accessToken as string;

      const pendiente = await como(tokenViejo, 'get', '/api/v1/mis-polizas').expect(403);
      expect(pendiente.body.details.motivo).toBe('POLITICA_PENDIENTE');

      await como(tokenViejo, 'post', '/api/v1/politica/aceptar')
        .send({ version: '1.0' })
        .expect(422);

      const aceptada = await como(tokenViejo, 'post', '/api/v1/politica/aceptar')
        .send({ version: '1.1' })
        .expect(200);
      await como(aceptada.body.accessToken as string, 'get', '/api/v1/mis-polizas').expect(200);

      const historial = await prisma.aceptacionPolitica.findMany({
        where: { usuarioId },
        orderBy: { aceptadaEn: 'asc' },
      });
      expect(historial.map((fila) => fila.version)).toEqual(['1.0', '1.1']);
    } finally {
      politica.POLITICA_DATOS_VERSION = original;
    }
  });
});
