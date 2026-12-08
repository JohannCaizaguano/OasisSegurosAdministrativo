import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { FORMATO_NUMERO_POLIZA, fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import type { PolizasRepositoryPort } from '../src/modules/polizas/application/ports/polizas.repository.port';
import { POLIZAS_REPOSITORY } from '../src/modules/polizas/application/ports/polizas.repository.port';
import { MarcarPolizasVencidasUseCase } from '../src/modules/polizas/application/use-cases/marcar-polizas-vencidas.use-case';
import { cedulaValida } from './identificaciones';

function sumarDias(fechaIso: string, dias: number): string {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return fecha.toISOString().slice(0, 10);
}

function extraerCorrelativo(numero: string): number {
  const partes = numero.split('-');
  return Number.parseInt(partes[2] ?? '0', 10);
}

/**
 * E2E del Sprint 7 sobre pólizas: HU-65 (correlativo automático concurrente, inmutabilidad en PATCH
 * e importación sin columna `numero`), HU-66 (guarda defensiva RN-01 por fechaFin y vencimiento
 * automático idempotente con bitácora del sistema) y HU-67 (filtros de vencimiento e indicador).
 */
describe('Pólizas Sprint 7: HU-65, HU-66 y HU-67 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let aseguradoraId: string;
  let aseguradoraRuc: string;
  let ramoId: string;

  const sufijo = Date.now();
  let contadorIp = 0;
  let contadorClientes = 0;

  function ip(): string {
    contadorIp += 1;
    return `192.0.2.${(contadorIp % 250) + 1}`;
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

  async function crearCliente(): Promise<{ id: string; identificacion: string }> {
    contadorClientes += 1;
    const identificacion = cedulaValida(sufijo + 7_100 + contadorClientes);
    const respuesta = await como(tokenOperador, 'post', '/api/v1/clientes')
      .send({
        tipoIdentificacion: 'CEDULA',
        identificacion,
        nombres: 'Cliente',
        apellidos: `S7 ${contadorClientes}`,
        email: `s7.poliza.${contadorClientes}.${sufijo}@example.com`,
      })
      .expect(201);
    return { id: respuesta.body.id as string, identificacion };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();

    prisma = app.get(PrismaService);
    const aseguradora = await prisma.aseguradora.findFirstOrThrow();
    aseguradoraId = aseguradora.id;
    aseguradoraRuc = aseguradora.ruc;
    ramoId = (await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VEHICULOS' } })).id;

    tokenAdmin = await login('admin@oasis.com', 'Admin.Oasis1');
    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('asigna correlativos consecutivos POL-AAAA-NNNNN en 2 POST /polizas concurrentes sin duplicado ni hueco (HU-65)', async () => {
    const cliente = await crearCliente();
    const hoy = fechaEnGuayaquil(new Date());
    const cuerpo = {
      clienteId: cliente.id,
      aseguradoraId,
      ramoId,
      primaTotal: '400.00',
      fechaInicio: hoy,
      fechaFin: sumarDias(hoy, 365),
    };

    const [primera, segunda] = await Promise.all([
      como(tokenOperador, 'post', '/api/v1/polizas').send(cuerpo).expect(201),
      como(tokenOperador, 'post', '/api/v1/polizas').send(cuerpo).expect(201),
    ]);

    const numero1 = primera.body.numero as string;
    const numero2 = segunda.body.numero as string;
    expect(numero1).toMatch(FORMATO_NUMERO_POLIZA);
    expect(numero2).toMatch(FORMATO_NUMERO_POLIZA);
    expect(numero1).not.toBe(numero2);

    const ordenados = [extraerCorrelativo(numero1), extraerCorrelativo(numero2)].sort(
      (a, b) => a - b,
    );
    expect(ordenados[1]).toBe(ordenados[0] + 1);
  });

  it('rechaza enviar numero en PATCH /polizas/:id con 400 (HU-65)', async () => {
    const cliente = await crearCliente();
    const hoy = fechaEnGuayaquil(new Date());
    const creada = await como(tokenOperador, 'post', '/api/v1/polizas')
      .send({
        clienteId: cliente.id,
        aseguradoraId,
        ramoId,
        primaTotal: '250.00',
        fechaInicio: hoy,
        fechaFin: sumarDias(hoy, 180),
      })
      .expect(201);

    const respuesta = await como(
      tokenOperador,
      'patch',
      `/api/v1/polizas/${creada.body.id as string}`,
    )
      .send({ numero: 'POL-2026-99999' })
      .expect(400);
    expect(JSON.stringify(respuesta.body.details)).toContain('numero');
  });

  it('importa pólizas sin columna numero y asigna correlativos consecutivos (HU-65, HU-34)', async () => {
    const cliente = await crearCliente();
    const marca = `Cobertura S7 ${sufijo}`;
    const csv = [
      'identificacionCliente,rucAseguradora,ramo,primaTotal,fechaInicio,fechaFin,numeroCuotas,cobertura,condiciones',
      `${cliente.identificacion},${aseguradoraRuc},VEHICULOS,300.00,01/01/2027,31/12/2027,1,${marca},`,
      `${cliente.identificacion},${aseguradoraRuc},VEHICULOS,450.00,01/01/2027,31/12/2027,2,${marca},`,
    ].join('\n');

    const vista = await como(tokenOperador, 'post', '/api/v1/importaciones/vista-previa')
      .field('tipo', 'POLIZAS')
      .attach('archivo', Buffer.from(csv, 'utf8'), { filename: 'polizas-s7.csv' })
      .expect(200);
    expect(vista.body.total).toBe(2);
    expect(vista.body.errores).toEqual([]);

    const confirmada = await como(
      tokenOperador,
      'post',
      `/api/v1/importaciones/${vista.body.id as string}/confirmar`,
    )
      .send({ confirmado: true })
      .expect(200);
    expect(confirmada.body).toMatchObject({ tipo: 'POLIZAS', importadas: 2, conError: 0 });

    const creadas = await prisma.poliza.findMany({
      where: { clienteId: cliente.id, cobertura: marca },
      orderBy: { numero: 'asc' },
    });
    expect(creadas).toHaveLength(2);
    expect(creadas[0].numero).toMatch(FORMATO_NUMERO_POLIZA);
    expect(creadas[1].numero).toMatch(FORMATO_NUMERO_POLIZA);
    expect(extraerCorrelativo(creadas[1].numero)).toBe(extraerCorrelativo(creadas[0].numero) + 1);
  });

  it('rechaza pagos sobre póliza con fechaFin pasada aunque siga VIGENTE y el caso de uso la vence de forma idempotente con bitácora del sistema (HU-66)', async () => {
    const cliente = await crearCliente();
    const hoy = fechaEnGuayaquil(new Date());
    const inicioPasado = sumarDias(hoy, -30);
    const ayer = sumarDias(hoy, -1);

    const poliza = await prisma.poliza.create({
      data: {
        numero: `POL-S7-VEN-${randomUUID().slice(0, 8)}`,
        clienteId: cliente.id,
        aseguradoraId,
        ramoId,
        primaTotal: '500.00',
        fechaInicio: new Date(`${inicioPasado}T00:00:00.000Z`),
        fechaFin: new Date(`${ayer}T00:00:00.000Z`),
        estado: 'VIGENTE',
        cuotas: {
          create: {
            numero: 1,
            valor: '500.00',
            fechaVencimiento: new Date(`${inicioPasado}T00:00:00.000Z`),
          },
        },
      },
    });

    const registroRechazado = await como(tokenOperador, 'post', '/api/v1/pagos')
      .send({
        polizaId: poliza.id,
        monto: '50.00',
        fechaPago: hoy,
        metodo: 'TRANSFERENCIA',
        referencia: `S7-VEN-REG-${randomUUID()}`,
      })
      .expect(422);
    expect(registroRechazado.body.details).toEqual({
      campo: 'polizaId',
      motivo: 'POLIZA_NO_VIGENTE',
    });

    const metodo = await prisma.metodoPago.findUniqueOrThrow({
      where: { codigo: 'TRANSFERENCIA' },
    });
    const pagoPrevio = await prisma.pago.create({
      data: {
        polizaId: poliza.id,
        monto: '50.00',
        fechaPago: new Date(`${ayer}T00:00:00.000Z`),
        metodoPagoId: metodo.id,
        referencia: `S7-VEN-VAL-${randomUUID()}`,
        estado: 'REGISTRADO',
      },
    });

    const validacionRechazada = await como(
      tokenOperador,
      'patch',
      `/api/v1/pagos/${pagoPrevio.id}/validar`,
    )
      .send({ confirmado: true })
      .expect(422);
    expect(validacionRechazada.body.details).toEqual({
      campo: 'polizaId',
      motivo: 'POLIZA_NO_VIGENTE',
    });

    const casoUso = new MarcarPolizasVencidasUseCase(
      app.get<PolizasRepositoryPort>(POLIZAS_REPOSITORY, { strict: false }),
      { ahora: () => new Date() },
    );

    const primeraEjecucion = await casoUso.ejecutar();
    expect(primeraEjecucion.actualizadas).toBeGreaterThanOrEqual(1);

    const polizaActualizada = await prisma.poliza.findUniqueOrThrow({ where: { id: poliza.id } });
    expect(polizaActualizada.estado).toBe('VENCIDA');

    const filaBitacora = await prisma.bitacoraAuditoria.findFirst({
      where: {
        accion: 'CAMBIAR_ESTADO',
        entidad: 'Poliza',
        entidadId: poliza.id,
      },
      orderBy: { creadoEn: 'desc' },
    });
    expect(filaBitacora).not.toBeNull();
    expect(filaBitacora?.usuarioId).toBeNull();
    expect(filaBitacora?.detalle).toMatchObject({
      origen: 'SISTEMA',
      estadoAnterior: 'VIGENTE',
      estadoNuevo: 'VENCIDA',
    });

    const bitacoraHttp = await como(tokenAdmin, 'get', '/api/v1/bitacora')
      .query({ entidad: 'Poliza', accion: 'CAMBIAR_ESTADO', pageSize: 50 })
      .expect(200);
    const registroSistema = (
      bitacoraHttp.body.data as Array<{
        entidadId: string | null;
        usuarioId: string | null;
        usuario: unknown;
      }>
    ).find((fila) => fila.entidadId === poliza.id);
    expect(registroSistema).toBeDefined();
    expect(registroSistema?.usuarioId).toBeNull();
    expect(registroSistema?.usuario).toBeNull();

    const segundaEjecucion = await casoUso.ejecutar();
    expect(segundaEjecucion.actualizadas).toBe(0);
  });

  it('filtra pólizas por venceEnDias (30/60) y rango venceDesde/venceHasta con diasParaVencer e indicador (HU-67)', async () => {
    const antesIndicadores = await como(tokenOperador, 'get', '/api/v1/indicadores').expect(200);
    const antesPorVencer = antesIndicadores.body.polizasPorVencer30Dias as number;

    const cliente = await crearCliente();
    const hoy = fechaEnGuayaquil(new Date());
    const inicio = sumarDias(hoy, -30);

    const en10Dias = await como(tokenOperador, 'post', '/api/v1/polizas')
      .send({
        clienteId: cliente.id,
        aseguradoraId,
        ramoId,
        primaTotal: '200.00',
        fechaInicio: inicio,
        fechaFin: sumarDias(hoy, 10),
      })
      .expect(201);
    const en45Dias = await como(tokenOperador, 'post', '/api/v1/polizas')
      .send({
        clienteId: cliente.id,
        aseguradoraId,
        ramoId,
        primaTotal: '200.00',
        fechaInicio: inicio,
        fechaFin: sumarDias(hoy, 45),
      })
      .expect(201);
    await como(tokenOperador, 'post', '/api/v1/polizas')
      .send({
        clienteId: cliente.id,
        aseguradoraId,
        ramoId,
        primaTotal: '200.00',
        fechaInicio: inicio,
        fechaFin: sumarDias(hoy, 90),
      })
      .expect(201);
    const cancelada = await como(tokenOperador, 'post', '/api/v1/polizas')
      .send({
        clienteId: cliente.id,
        aseguradoraId,
        ramoId,
        primaTotal: '200.00',
        fechaInicio: inicio,
        fechaFin: sumarDias(hoy, 12),
      })
      .expect(201);
    await como(tokenOperador, 'post', `/api/v1/polizas/${cancelada.body.id as string}/estado`)
      .send({ estado: 'CANCELADA' })
      .expect(200);

    const en30 = await como(tokenOperador, 'get', '/api/v1/polizas')
      .query({ clienteId: cliente.id, venceEnDias: 30 })
      .expect(200);
    expect(en30.body.data.map((p: { id: string }) => p.id)).toEqual([en10Dias.body.id]);
    expect(en30.body.data[0].diasParaVencer).toBe(10);

    const en60 = await como(tokenOperador, 'get', '/api/v1/polizas')
      .query({ clienteId: cliente.id, venceEnDias: 60 })
      .expect(200);
    expect(en60.body.data.map((p: { id: string }) => p.id)).toEqual([
      en10Dias.body.id,
      en45Dias.body.id,
    ]);
    expect(en60.body.data.map((p: { diasParaVencer: number }) => p.diasParaVencer)).toEqual([
      10, 45,
    ]);

    const rango = await como(tokenOperador, 'get', '/api/v1/polizas')
      .query({
        clienteId: cliente.id,
        venceDesde: sumarDias(hoy, 40),
        venceHasta: sumarDias(hoy, 50),
      })
      .expect(200);
    expect(rango.body.data.map((p: { id: string }) => p.id)).toEqual([en45Dias.body.id]);

    const despuesIndicadores = await como(tokenOperador, 'get', '/api/v1/indicadores').expect(200);
    expect(despuesIndicadores.body.polizasPorVencer30Dias).toBe(antesPorVencer + 1);
  });
});
