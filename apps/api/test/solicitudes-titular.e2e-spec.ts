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
 * HU-53 y D12/D13 de punta a punta: vencimiento a 10 días, listado por vencimiento con `porVencer`,
 * exportación sin sal ni payload, y eliminación que anonimiza sin borrar registros, cierra
 * sesiones y deja la verificación en NO_ENCONTRADO.
 */
describe('Solicitudes del titular (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let contadorIp = 0;
  const sufijo = Date.now();

  function ip(): string {
    contadorIp += 1;
    return `198.19.1.${(contadorIp % 250) + 1}`;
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

  interface ClienteConDatos {
    clienteId: string;
    email: string;
    polizaId: string;
    polizaNumero: string;
    pagoId: string;
    reciboId: string;
    codigo: string;
  }

  async function crearClienteConPago(semilla: number, prefijo: string): Promise<ClienteConDatos> {
    const email = `${prefijo}.${sufijo}@example.com`;
    const cliente = await como(tokenAdmin, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion: cedulaValida(sufijo + semilla),
        nombres: `Titular ${prefijo}`,
        apellidos: `Datos ${sufijo}`,
        email,
      })
      .expect(201);
    const aseguradora = await prisma.aseguradora.findFirstOrThrow();
    const ramo = await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VIDA' } });
    const poliza = await como(tokenAdmin, 'post', '/api/v1/polizas')
      .send({
        clienteId: cliente.body.id,
        aseguradoraId: aseguradora.id,
        ramoId: ramo.id,
        primaTotal: '300.00',
        fechaInicio: '2026-01-01',
        fechaFin: '2027-12-31',
      })
      .expect(201);
    const pago = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId: poliza.body.id,
        monto: '120.00',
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

    return {
      clienteId: cliente.body.id as string,
      email,
      polizaId: poliza.body.id as string,
      polizaNumero: poliza.body.numero as string,
      pagoId: pago.body.id as string,
      reciboId: validado.body.recibo.id as string,
      codigo: validado.body.recibo.codigo as string,
    };
  }

  let acceso: ClienteConDatos;
  let solicitudAccesoId: string;
  let solicitudPorVencerId: string;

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
    acceso = await crearClienteConPago(600, 'acceso');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('1. registra la solicitud con vencimiento a 10 días calendario (HU-53.1, D12)', async () => {
    const respuesta = await como(tokenOperador, 'post', '/api/v1/solicitudes-titular')
      .send({ clienteId: acceso.clienteId, tipo: 'ACCESO' })
      .expect(201);

    solicitudAccesoId = respuesta.body.id as string;
    expect(respuesta.body).toMatchObject({
      clienteId: acceso.clienteId,
      tipo: 'ACCESO',
      estado: 'PENDIENTE',
      porVencer: false,
    });
    const recibida = Date.parse(respuesta.body.recibidaEn as string);
    const vence = Date.parse(respuesta.body.venceEn as string);
    expect(vence - recibida).toBe(10 * 24 * 60 * 60 * 1000);
  });

  it('2. lista por vencimiento y marca porVencer con dos días o menos (HU-53.1, D12)', async () => {
    const segunda = await como(tokenOperador, 'post', '/api/v1/solicitudes-titular')
      .send({ clienteId: acceso.clienteId, tipo: 'ACCESO' })
      .expect(201);
    solicitudPorVencerId = segunda.body.id as string;
    await prisma.solicitudTitular.update({
      where: { id: solicitudPorVencerId },
      data: { venceEn: new Date(Date.now() + 24 * 60 * 60 * 1000) },
    });

    // Filtra por el cliente propio: la base acumula solicitudes de corridas anteriores.
    const respuesta = await como(tokenOperador, 'get', '/api/v1/solicitudes-titular')
      .query({ q: acceso.email })
      .expect(200);
    const fechas = (respuesta.body.data as Array<{ venceEn: string }>).map((fila) =>
      Date.parse(fila.venceEn),
    );
    expect(fechas).toEqual([...fechas].sort((a, b) => a - b));

    const cercana = (respuesta.body.data as Array<Record<string, unknown>>).find(
      (fila) => fila.id === solicitudPorVencerId,
    );
    const normal = (respuesta.body.data as Array<Record<string, unknown>>).find(
      (fila) => fila.id === solicitudAccesoId,
    );
    expect(cercana).toMatchObject({ porVencer: true });
    expect(normal).toMatchObject({ porVencer: false });
  });

  it('3. la exportación exige una solicitud de acceso resuelta (HU-53.2, D13)', async () => {
    const antes = await como(
      tokenAdmin,
      'get',
      `/api/v1/solicitudes-titular/${solicitudAccesoId}/exportacion`,
    ).expect(422);
    expect(antes.body.details.motivo).toBe('SOLICITUD_NO_RESUELTA');
  });

  it('4. exporta los datos personales con pólizas, pagos y recibos, sin sal ni payload (D13)', async () => {
    const resuelta = await como(
      tokenOperador,
      'post',
      `/api/v1/solicitudes-titular/${solicitudAccesoId}/resolver`,
    )
      .send({ nota: 'Entrega de datos al titular' })
      .expect(200);
    expect(resuelta.body.estado).toBe('RESUELTA');

    const respuesta = await como(
      tokenAdmin,
      'get',
      `/api/v1/solicitudes-titular/${solicitudAccesoId}/exportacion`,
    ).expect(200);

    expect(respuesta.headers['content-type']).toContain('application/json');
    expect(respuesta.headers['content-disposition']).toContain(
      `attachment; filename="datos-titular-${acceso.clienteId}.json"`,
    );
    const contenido =
      typeof respuesta.body === 'object' && respuesta.body !== null
        ? (respuesta.body as Record<string, unknown>)
        : (JSON.parse(respuesta.text as string) as Record<string, unknown>);

    expect(contenido.cliente).toMatchObject({
      identificacion: cedulaValida(sufijo + 600),
      email: acceso.email,
    });
    expect(contenido.polizas).toEqual([
      expect.objectContaining({ numero: acceso.polizaNumero, estado: 'VIGENTE' }),
    ]);
    expect(contenido.pagos).toEqual([
      expect.objectContaining({ numeroPoliza: acceso.polizaNumero, monto: '120.00' }),
    ]);
    expect(contenido.recibos).toEqual([
      expect.objectContaining({ codigo: acceso.codigo, estado: 'PENDIENTE_ANCLAJE' }),
    ]);

    const enBase = await prisma.recibo.findUniqueOrThrow({ where: { id: acceso.reciboId } });
    const texto = JSON.stringify(contenido);
    expect(texto).not.toContain('payloadCanonico');
    expect(texto).not.toContain(enBase.sal);
  });

  it('5. la eliminación la rechaza el OPERADOR y la ejecuta el ADMIN (D13)', async () => {
    const eliminar = await crearClienteConPago(700, 'eliminar');
    const solicitud = await como(tokenAdmin, 'post', '/api/v1/solicitudes-titular')
      .send({ clienteId: eliminar.clienteId, tipo: 'ELIMINACION' })
      .expect(201);
    const solicitudId = solicitud.body.id as string;

    const clienteAntes = await prisma.cliente.findUniqueOrThrow({
      where: { id: eliminar.clienteId },
    });
    const antes = {
      polizas: await prisma.poliza.count({ where: { clienteId: eliminar.clienteId } }),
      pagos: await prisma.pago.count({ where: { poliza: { clienteId: eliminar.clienteId } } }),
      recibos: await prisma.recibo.count({
        where: { pago: { poliza: { clienteId: eliminar.clienteId } } },
      }),
    };

    // La cuenta del cliente permite comprobar que la sesión se cierra al anonimizar.
    const cuenta = await como(tokenAdmin, 'post', `/api/v1/clientes/${eliminar.clienteId}/cuenta`)
      .send({})
      .expect(201);
    const tokenTitular = await login(eliminar.email, cuenta.body.contrasenaTemporal as string);
    await como(tokenTitular, 'get', '/api/v1/auth/me').expect(200);

    const prohibida = await como(
      tokenOperador,
      'post',
      `/api/v1/solicitudes-titular/${solicitudId}/resolver`,
    )
      .send({ nota: 'Intento del operador' })
      .expect(403);
    expect(prohibida.body.code).toBe('PROHIBIDO');

    await como(tokenAdmin, 'post', `/api/v1/solicitudes-titular/${solicitudId}/resolver`)
      .send({ nota: 'Eliminación solicitada por el titular' })
      .expect(200);

    // Registros intactos: la fila existe y los conteos no cambian.
    const anonimizado = await prisma.cliente.findUniqueOrThrow({
      where: { id: eliminar.clienteId },
    });
    expect(anonimizado).toMatchObject({
      tipoPersona: 'NATURAL',
      nombres: 'Titular',
      apellidos: 'anonimizado',
      razonSocial: null,
      email: `anonimizado+${eliminar.clienteId}@invalid.local`,
      telefono: null,
      busqueda: null,
      activo: false,
    });
    expect(anonimizado.identificacion).toMatch(/^ANON-[0-9a-f]{8}$/);
    expect(anonimizado.identificacion).not.toBe(clienteAntes.identificacion);
    expect({
      polizas: await prisma.poliza.count({ where: { clienteId: eliminar.clienteId } }),
      pagos: await prisma.pago.count({ where: { poliza: { clienteId: eliminar.clienteId } } }),
      recibos: await prisma.recibo.count({
        where: { pago: { poliza: { clienteId: eliminar.clienteId } } },
      }),
    }).toEqual(antes);

    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { clienteId: eliminar.clienteId },
    });
    expect(usuario).toMatchObject({
      email: `anonimizado+${eliminar.clienteId}@invalid.local`,
      nombre: 'Titular anonimizado',
      activo: false,
    });

    // Sesiones cerradas y recibos vaciados sin borrarse.
    await como(tokenTitular, 'get', '/api/v1/auth/me').expect(401);
    const recibos = await prisma.recibo.findMany({
      where: { pago: { poliza: { clienteId: eliminar.clienteId } } },
    });
    expect(recibos).toHaveLength(antes.recibos);
    for (const recibo of recibos) {
      expect(recibo.sal).toBe('');
      expect(recibo.payloadCanonico).toBe('');
      expect(recibo.anonimizadoEn).not.toBeNull();
    }

    // La verificación ya no encuentra el recibo (D13).
    const verificacion = await como(
      tokenAdmin,
      'get',
      `/api/v1/recibos/${eliminar.codigo}/verificacion`,
    ).expect(200);
    expect(verificacion.body).toMatchObject({ codigo: eliminar.codigo, estado: 'NO_ENCONTRADO' });

    // Bitácora: RESOLVER de la solicitud y ANONIMIZAR del cliente, sin valores personales.
    const anonimizar = await prisma.bitacoraAuditoria.findFirstOrThrow({
      where: { accion: 'ANONIMIZAR', entidad: 'Cliente', entidadId: eliminar.clienteId },
    });
    expect(anonimizar.detalle).toEqual({
      metodo: 'POST',
      ruta: '/:id/resolver',
      requestId: null,
    });
    const resolver = await prisma.bitacoraAuditoria.findFirstOrThrow({
      where: { accion: 'RESOLVER', entidad: 'SolicitudTitular', entidadId: solicitudId },
    });
    expect(resolver).not.toBeNull();
    const filas = await prisma.bitacoraAuditoria.findMany({
      where: { entidadId: { in: [eliminar.clienteId, solicitudId] } },
    });
    const bitacora = JSON.stringify(filas);
    expect(bitacora).not.toContain(clienteAntes.identificacion);
    expect(bitacora).not.toContain(clienteAntes.email);
    expect(bitacora).not.toContain(`Titular eliminar`);
  });
});
