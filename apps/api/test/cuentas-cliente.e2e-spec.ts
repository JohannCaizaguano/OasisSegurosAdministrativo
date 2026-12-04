import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type Redis from 'ioredis';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.module';
import { WorkerModule } from '../src/worker.module';
import { limpiarCola } from './colas';
import { cedulaValida } from './identificaciones';
import { esperarCorreo, limpiarMailpit, paraConAsunto } from './mailpit';

/**
 * HU-05 (D1, D2 y D3) de punta a punta: creación de la cuenta del cliente con contraseña temporal,
 * primer ingreso forzado, correo `cuenta-creada` en Mailpit y desactivación/reactivación de la
 * cuenta junto con sus sesiones. El worker se levanta en el mismo proceso para enviar el correo.
 */
describe('Cuentas de cliente (e2e)', () => {
  let app: NestExpressApplication;
  let worker: INestApplicationContext | undefined;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let contadorIp = 0;
  const sufijo = Date.now();
  const PASSWORD_NUEVA = 'Nueva.Clave21';

  function ip(): string {
    contadorIp += 1;
    return `198.51.100.${(contadorIp % 250) + 1}`;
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

  async function crearCliente(
    nombre: string,
    email: string,
    semilla: number,
  ): Promise<{ id: string; email: string }> {
    const respuesta = await como(tokenAdmin, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + semilla),
        nombres: nombre,
        apellidos: `Cuenta ${sufijo}`,
        email,
      })
      .expect(201);
    return { id: respuesta.body.id as string, email: respuesta.body.email as string };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    const sesion = await login('admin@oasis.com', 'Admin.Oasis1');
    tokenAdmin = sesion.body.accessToken as string;

    // El worker envía los correos encolados por el API; la cola se limpia antes de arrancarlo.
    await limpiarCola(app.get<Redis>(REDIS_CLIENT, { strict: false }), 'notificaciones');
    await limpiarMailpit();
    worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
  });

  afterAll(async () => {
    await worker?.close();
    await app?.close();
  });

  const emailA = `cuenta.a.${sufijo}@example.com`;
  let clienteA: { id: string; email: string };
  let contrasenaTemporal = '';

  it('1. crea la cuenta CLIENTE con contraseña temporal y correo (HU-05.1, HU-05.2, D1)', async () => {
    clienteA = await crearCliente(`Cuenta A ${sufijo}`, emailA, 100);

    const respuesta = await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteA.id}/cuenta`)
      .send({})
      .expect(201);

    expect(respuesta.body.usuario).toMatchObject({
      email: emailA,
      rol: 'CLIENTE',
      activo: true,
    });
    expect(respuesta.body.contrasenaTemporal).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(respuesta.body.correoEnviado).toBe(true);
    contrasenaTemporal = respuesta.body.contrasenaTemporal as string;

    const usuario = await prisma.usuario.findUniqueOrThrow({ where: { email: emailA } });
    expect(usuario).toMatchObject({
      rol: 'CLIENTE',
      clienteId: clienteA.id,
      debeCambiarContrasena: true,
      politicaVersion: null,
    });

    // La contraseña se devuelve una sola vez: la ficha solo muestra el estado de la cuenta.
    const ficha = await como(tokenAdmin, 'get', `/api/v1/clientes/${clienteA.id}`).expect(200);
    expect(ficha.body.cuenta).toEqual({ estado: 'PENDIENTE_PRIMER_INGRESO', email: emailA });
    expect(JSON.stringify(ficha.body)).not.toContain(contrasenaTemporal);
  });

  it('2. el segundo intento es 409 CUENTA_EXISTENTE (HU-05.4)', async () => {
    const respuesta = await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteA.id}/cuenta`)
      .send({})
      .expect(409);

    expect(respuesta.body).toMatchObject({
      code: 'CONFLICTO',
      details: { campo: 'clienteId', motivo: 'CUENTA_EXISTENTE' },
    });
  });

  it('3. un correo usado por otra cuenta es 409 EMAIL_DUPLICADO (D1)', async () => {
    const clienteB = await crearCliente(
      `Cuenta B ${sufijo}`,
      `cuenta.b.${sufijo}@example.com`,
      200,
    );

    const respuesta = await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteB.id}/cuenta`)
      .send({ email: emailA })
      .expect(409);

    expect(respuesta.body).toMatchObject({
      code: 'CONFLICTO',
      details: { campo: 'email', motivo: 'EMAIL_DUPLICADO' },
    });
  });

  it('4. un cliente inactivo no admite cuenta → 422 CLIENTE_INACTIVO (D1)', async () => {
    const clienteC = await crearCliente(
      `Cuenta C ${sufijo}`,
      `cuenta.c.${sufijo}@example.com`,
      300,
    );
    await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteC.id}/desactivar`).expect(200);

    const respuesta = await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteC.id}/cuenta`)
      .send({})
      .expect(422);

    expect(respuesta.body).toMatchObject({
      code: 'REGLA_NEGOCIO',
      details: { campo: 'clienteId', motivo: 'CLIENTE_INACTIVO' },
    });
  });

  it('5. el correo cuenta-creada llega a Mailpit con la contraseña y el enlace (D1, D15)', async () => {
    const { cuerpo } = await esperarCorreo(paraConAsunto(emailA, 'Su cuenta de Oasis Seguros'));

    expect(cuerpo.Text).toContain(contrasenaTemporal);
    expect(cuerpo.Text).toContain('http://localhost:5173/login');
    expect(cuerpo.HTML).toContain('Contraseña temporal');
  });

  it('6. sin correo del cliente → correoEnviado: false y la cuenta nace igual (D1)', async () => {
    // El correo vacío es único en `usuario`: se retira el de una corrida anterior.
    await prisma.usuario.deleteMany({ where: { email: '' } });
    await prisma.cliente.deleteMany({ where: { email: '' } });
    const sinCorreo = await prisma.cliente.create({
      data: {
        tipoPersona: 'NATURAL',
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + 400),
        nombres: 'Sin',
        apellidos: `Correo ${sufijo}`,
        email: '',
      },
    });

    const respuesta = await como(tokenAdmin, 'post', `/api/v1/clientes/${sinCorreo.id}/cuenta`)
      .send({})
      .expect(201);

    expect(respuesta.body.correoEnviado).toBe(false);
    expect(respuesta.body.contrasenaTemporal).toMatch(/^[A-Za-z0-9]{16}$/);
  });

  it('7. con dc cualquier ruta salvo las permitidas → 403 CAMBIO_CONTRASENA_REQUERIDO (D2)', async () => {
    const ingreso = await login(emailA, contrasenaTemporal);
    const tokenTemporal = ingreso.body.accessToken as string;

    const me = await como(tokenTemporal, 'get', '/api/v1/auth/me').expect(200);
    expect(me.body).toMatchObject({ debeCambiarContrasena: true, politicaPendiente: true });

    const bloqueada = await como(tokenTemporal, 'get', '/api/v1/mis-polizas').expect(403);
    expect(bloqueada.body).toMatchObject({
      code: 'PROHIBIDO',
      details: { motivo: 'CAMBIO_CONTRASENA_REQUERIDO' },
    });
    const politica = await como(tokenTemporal, 'post', '/api/v1/politica/aceptar')
      .send({ version: '1.0' })
      .expect(403);
    expect(politica.body.details.motivo).toBe('CAMBIO_CONTRASENA_REQUERIDO');
  });

  it('8. tras cambiar la contraseña se desbloquea y la política queda pendiente (D2)', async () => {
    const ingreso = await login(emailA, contrasenaTemporal);
    const tokenTemporal = ingreso.body.accessToken as string;

    const cambio = await como(tokenTemporal, 'post', '/api/v1/auth/cambiar-contrasena')
      .send({ actual: contrasenaTemporal, nueva: PASSWORD_NUEVA })
      .expect(200);
    const tokenNuevo = cambio.body.accessToken as string;

    const me = await como(tokenNuevo, 'get', '/api/v1/auth/me').expect(200);
    expect(me.body).toMatchObject({ debeCambiarContrasena: false, politicaPendiente: true });

    // Sin la política aceptada, el guard de D4 sigue bloqueando el portal.
    const portal = await como(tokenNuevo, 'get', '/api/v1/mis-polizas').expect(403);
    expect(portal.body.details.motivo).toBe('POLITICA_PENDIENTE');

    const politica = await como(tokenNuevo, 'post', '/api/v1/politica/aceptar')
      .send({ version: '1.0' })
      .expect(200);
    const tokenFinal = politica.body.accessToken as string;
    await como(tokenFinal, 'get', '/api/v1/mis-polizas').expect(200);
  });

  it('9. desactivar el cliente cierra sus sesiones y reactivarlo reactiva la cuenta (D3)', async () => {
    const ingreso = await login(emailA, PASSWORD_NUEVA);
    const token = ingreso.body.accessToken as string;
    await como(token, 'get', '/api/v1/mis-polizas').expect(200);

    await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteA.id}/desactivar`).expect(200);

    const cuenta = await prisma.usuario.findUniqueOrThrow({ where: { email: emailA } });
    expect(cuenta.activo).toBe(false);
    const ficha = await como(tokenAdmin, 'get', `/api/v1/clientes/${clienteA.id}`).expect(200);
    expect(ficha.body.cuenta).toEqual({ estado: 'DESACTIVADA', email: emailA });
    await como(token, 'get', '/api/v1/auth/me').expect(401);

    await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteA.id}/reactivar`).expect(200);

    const reactivada = await prisma.usuario.findUniqueOrThrow({ where: { email: emailA } });
    expect(reactivada.activo).toBe(true);
    const reingreso = await login(emailA, PASSWORD_NUEVA);
    await como(reingreso.body.accessToken as string, 'get', '/api/v1/mis-polizas').expect(200);
  });

  it('10. un usuario CLIENTE del seed sigue sin poder crear cuentas → 403', async () => {
    const sesion = await login('cliente@oasis.com', 'Cliente.Oasis1');
    await como(sesion.body.accessToken as string, 'post', `/api/v1/clientes/${clienteA.id}/cuenta`)
      .send({})
      .expect(403);
  });

  // Los usuarios con bitácora no se pueden borrar (RN-17): los datos de la prueba quedan
  // marcados con el sufijo de la corrida.
});
