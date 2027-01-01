import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

/**
 * E2E de HU-60 (gestión de cuentas de clientes): listado paginado y búsqueda en
 * `GET /usuarios/clientes`, restablecimiento de contraseña temporal revocando sesiones,
 * desactivación y reactivación independiente del cliente, y control de acceso por rol/tipo.
 */
describe('Gestión de cuentas de clientes HU-60 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let tokenClienteSeed: string;

  const sufijo = Date.now();
  const PASSWORD_INICIAL = 'Cliente.S7Uno1';
  let contadorIp = 0;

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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    tokenAdmin = (await login('admin@oasis.com', 'Admin.Oasis1')).body.accessToken as string;
    tokenOperador = (await login('operador@oasis.com', 'Operador.Oasis1')).body
      .accessToken as string;
    tokenClienteSeed = (await login('cliente@oasis.com', 'Cliente.Oasis1')).body
      .accessToken as string;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('lista, busca, restablece contraseña, desactiva y reactiva una cuenta de cliente (HU-60)', async () => {
    const email = `hu60.${sufijo}@example.com`;
    const cedula = cedulaValida(sufijo + 60_001);

    const cliente = await como(tokenAdmin, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedula,
        nombres: 'Lucía',
        apellidos: `Gestión ${sufijo}`,
        email,
      })
      .expect(201);
    const clienteId = cliente.body.id as string;

    const cuenta = await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteId}/cuenta`)
      .send({})
      .expect(201);
    const usuarioId = cuenta.body.usuario.id as string;
    const temporalInicial = cuenta.body.contrasenaTemporal as string;

    // 1. El cliente completa el primer ingreso y acepta la política para tener una sesión activa.
    const primerLogin = await login(email, temporalInicial);
    const cambio = await como(
      primerLogin.body.accessToken as string,
      'post',
      '/api/v1/auth/cambiar-contrasena',
    )
      .send({
        actual: temporalInicial,
        nueva: PASSWORD_INICIAL,
      })
      .expect(200);
    const politica = await como(
      cambio.body.accessToken as string,
      'post',
      '/api/v1/politica/aceptar',
    )
      .send({ version: '1.0' })
      .expect(200);
    const tokenCliente = politica.body.accessToken as string;

    // 2. GET /usuarios/clientes paginado y con búsqueda devuelve la cuenta sin `ultimoIngresoEn`.
    const listado = await como(tokenAdmin, 'get', '/api/v1/usuarios/clientes')
      .query({ q: email, page: 1, pageSize: 10, activo: 'true' })
      .expect(200);
    expect(listado.body.meta).toMatchObject({ page: 1, pageSize: 10, total: 1 });
    expect(listado.body.data).toEqual([
      expect.objectContaining({
        id: usuarioId,
        email,
        activo: true,
        debeCambiarContrasena: false,
        clienteId,
        clienteIdentificacion: cedula,
        clienteActivo: true,
      }),
    ]);
    expect(listado.body.data[0].ultimoIngresoEn).toEqual(expect.any(String));

    // 3. Restablecer contraseña devuelve una temporal única y revoca la sesión anterior.
    const restablecida = await como(
      tokenAdmin,
      'post',
      `/api/v1/usuarios/clientes/${usuarioId}/restablecer-contrasena`,
    )
      .send({})
      .expect(200);
    const nuevaTemporal = restablecida.body.contrasenaTemporal as string;
    expect(nuevaTemporal).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(nuevaTemporal).not.toBe(temporalInicial);
    expect(typeof restablecida.body.correoEnviado).toBe('boolean');

    await como(tokenCliente, 'get', '/api/v1/auth/me').expect(401);

    const bitacoraRestablecer = await prisma.bitacoraAuditoria.findFirst({
      where: { accion: 'RESTABLECER', entidad: 'Usuario', entidadId: usuarioId },
      orderBy: { creadoEn: 'desc' },
    });
    expect(bitacoraRestablecer).not.toBeNull();

    // 4. Inicia sesión con la temporal nueva (debeCambiarContrasena: true) y luego el ADMIN la desactiva.
    const sesionTemporal = await login(email, nuevaTemporal);
    const tokenConTemporal = sesionTemporal.body.accessToken as string;
    const meTemporal = await como(tokenConTemporal, 'get', '/api/v1/auth/me').expect(200);
    expect(meTemporal.body.debeCambiarContrasena).toBe(true);

    await como(tokenAdmin, 'post', `/api/v1/usuarios/clientes/${usuarioId}/desactivar`)
      .send({})
      .expect(200);

    await como(tokenConTemporal, 'get', '/api/v1/auth/me').expect(401);
    const clienteEnBase = await prisma.cliente.findUniqueOrThrow({ where: { id: clienteId } });
    expect(clienteEnBase.activo).toBe(true);

    // 5. Reactiva la cuenta cuando el cliente sigue activo.
    await como(tokenAdmin, 'post', `/api/v1/usuarios/clientes/${usuarioId}/reactivar`)
      .send({})
      .expect(200);
    const usuarioReactivado = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    expect(usuarioReactivado.activo).toBe(true);

    // 6. Si el cliente se desactiva, reactivar la cuenta responde 422 CLIENTE_INACTIVO.
    await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteId}/desactivar`).expect(200);
    const rechazoInactivo = await como(
      tokenAdmin,
      'post',
      `/api/v1/usuarios/clientes/${usuarioId}/reactivar`,
    )
      .send({})
      .expect(422);
    expect(rechazoInactivo.body.details).toEqual({
      campo: 'clienteId',
      motivo: 'CLIENTE_INACTIVO',
    });
  });

  it('niega acceso a OPERADOR y CLIENTE con 403 y devuelve 404 para IDs del personal (HU-60)', async () => {
    const operador = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'operador@oasis.com' },
      select: { id: true },
    });

    for (const token of [tokenOperador, tokenClienteSeed]) {
      await como(token, 'get', '/api/v1/usuarios/clientes').expect(403);
      await como(
        token,
        'post',
        `/api/v1/usuarios/clientes/${operador.id}/restablecer-contrasena`,
      ).expect(403);
      await como(token, 'post', `/api/v1/usuarios/clientes/${operador.id}/desactivar`).expect(403);
      await como(token, 'post', `/api/v1/usuarios/clientes/${operador.id}/reactivar`).expect(403);
    }

    await como(
      tokenAdmin,
      'post',
      `/api/v1/usuarios/clientes/${operador.id}/restablecer-contrasena`,
    ).expect(404);
    await como(tokenAdmin, 'post', `/api/v1/usuarios/clientes/${operador.id}/desactivar`).expect(
      404,
    );
    await como(tokenAdmin, 'post', `/api/v1/usuarios/clientes/${operador.id}/reactivar`).expect(
      404,
    );
  });
});
