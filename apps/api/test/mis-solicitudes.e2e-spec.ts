import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

/**
 * HU-84 (Ola I5): el CLIENTE registra sus solicitudes desde el portal con su detalle, ve solo las
 * suyas y el personal las resuelve sin perder lo que pidió el titular. Auditoría CREAR y RESOLVER.
 */
describe('Solicitudes del cliente desde el portal (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let tokenCliente: string;
  let adminId: string;
  let clienteAId: string;
  let clienteBId: string;
  let solicitudBId: string;
  let contadorIp = 0;
  const sufijo = Date.now();

  function ip(): string {
    contadorIp += 1;
    return `198.20.3.${(contadorIp % 250) + 1}`;
  }

  function como(token: string, metodo: 'get' | 'post', ruta: string) {
    return request(app.getHttpServer())
      [metodo](ruta)
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${token}`);
  }

  async function login(email: string, password: string, cabeceraIp = ip()) {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', cabeceraIp)
      .send({ email, password })
      .expect(200);
  }

  async function crearCliente(prefijo: string): Promise<{ id: string; email: string }> {
    const email = `${prefijo}.${sufijo}@example.com`;
    const respuesta = await como(tokenAdmin, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + (prefijo === 'portal.a' ? 200 : 201)),
        nombres: `Portal ${prefijo}`,
        apellidos: `Solicitud ${sufijo}`,
        email,
      })
      .expect(201);
    return { id: respuesta.body.id as string, email };
  }

  async function crearCuentaYEntrar(clienteId: string, email: string): Promise<string> {
    const cuenta = await como(tokenAdmin, 'post', `/api/v1/clientes/${clienteId}/cuenta`)
      .send({})
      .expect(201);
    const temporal = await login(email, cuenta.body.contrasenaTemporal as string);
    const cambiada = await request(app.getHttpServer())
      .post('/api/v1/auth/cambiar-contrasena')
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${temporal.body.accessToken as string}`)
      .send({ actual: cuenta.body.contrasenaTemporal, nueva: 'Cliente.Nueva1' })
      .expect(200);
    // La cuenta nueva nace con la política pendiente: sin aceptarla el portal responde 403.
    const politica = await request(app.getHttpServer())
      .post('/api/v1/politica/aceptar')
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${cambiada.body.accessToken as string}`)
      .send({ version: '1.0' })
      .expect(200);
    return politica.body.accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();
    prisma = app.get(PrismaService);

    const sesionAdmin = await login('admin@oasis.com', 'Admin.Oasis1');
    tokenAdmin = sesionAdmin.body.accessToken as string;
    adminId = sesionAdmin.body.usuario.id as string;
    tokenOperador = (await login('operador@oasis.com', 'Operador.Oasis1')).body
      .accessToken as string;

    const clienteA = await crearCliente('portal.a');
    clienteAId = clienteA.id;
    const clienteB = await crearCliente('portal.b');
    clienteBId = clienteB.id;

    // Solicitud de otro cliente, registrada por el personal: no debe aparecer en el portal de A.
    const solicitudB = await como(tokenAdmin, 'post', '/api/v1/solicitudes-titular')
      .send({ clienteId: clienteBId, tipo: 'ACCESO' })
      .expect(201);
    solicitudBId = solicitudB.body.id as string;

    tokenCliente = await crearCuentaYEntrar(clienteA.id, clienteA.email);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('el CLIENTE crea su solicitud con detalle, nota nula y plazo de 10 días', async () => {
    const detalle = `Quiero corregir mi correo de contacto ${sufijo}`;
    const respuesta = await como(tokenCliente, 'post', '/api/v1/mis-solicitudes')
      .send({ tipo: 'RECTIFICACION', detalle })
      .expect(201);

    expect(respuesta.body).toMatchObject({
      clienteId: clienteAId,
      tipo: 'RECTIFICACION',
      estado: 'PENDIENTE',
      detalleCliente: detalle,
      nota: null,
      porVencer: false,
    });
    const recibida = Date.parse(respuesta.body.recibidaEn as string);
    const vence = Date.parse(respuesta.body.venceEn as string);
    expect(vence - recibida).toBe(10 * 24 * 60 * 60 * 1000);

    const fila = await prisma.bitacoraAuditoria.findFirstOrThrow({
      where: {
        accion: 'CREAR',
        entidad: 'SolicitudTitular',
        entidadId: respuesta.body.id as string,
      },
    });
    expect(fila.usuarioId).toBeTruthy();
  });

  it('el CLIENTE solo ve sus propias solicitudes', async () => {
    const respuesta = await como(tokenCliente, 'get', '/api/v1/mis-solicitudes').expect(200);

    const filas = respuesta.body.data as Array<{ id: string; clienteId: string }>;
    expect(respuesta.body.meta.total).toBeGreaterThanOrEqual(1);
    expect(filas.map((fila) => fila.id)).not.toContain(solicitudBId);
    for (const fila of filas) {
      expect(fila.clienteId).toBe(clienteAId);
    }
    expect(filas.some((fila) => fila.clienteId === clienteBId)).toBe(false);
  });

  it('el personal resuelve sin perder el detalle y deja la nota y la bitácora RESOLVER', async () => {
    const propias = await como(tokenCliente, 'get', '/api/v1/mis-solicitudes').expect(200);
    const solicitud = (
      propias.body.data as Array<{ id: string; detalleCliente: string | null }>
    )[0];
    const nota = `Respondido por el personal ${sufijo}`;

    const resuelta = await como(
      tokenAdmin,
      'post',
      `/api/v1/solicitudes-titular/${solicitud.id}/resolver`,
    )
      .send({ nota })
      .expect(200);

    expect(resuelta.body).toMatchObject({
      id: solicitud.id,
      estado: 'RESUELTA',
      detalleCliente: solicitud.detalleCliente,
      nota,
      resueltaPorId: adminId,
    });

    const enBase = await prisma.solicitudTitular.findUniqueOrThrow({
      where: { id: solicitud.id },
    });
    expect(enBase.detalleCliente).toBe(solicitud.detalleCliente);
    expect(enBase.nota).toBe(nota);

    const bitacora = await prisma.bitacoraAuditoria.findFirstOrThrow({
      where: { accion: 'RESOLVER', entidad: 'SolicitudTitular', entidadId: solicitud.id },
      orderBy: { creadoEn: 'desc' },
    });
    expect(bitacora.usuarioId).toBe(adminId);
  });

  it('el ADMIN y el OPERADOR no usan el portal de solicitudes del cliente', async () => {
    await como(tokenAdmin, 'get', '/api/v1/mis-solicitudes').expect(403);
    await como(tokenOperador, 'get', '/api/v1/mis-solicitudes').expect(403);
    await como(tokenOperador, 'post', '/api/v1/mis-solicitudes')
      .send({ tipo: 'ACCESO' })
      .expect(403);
  });
});
