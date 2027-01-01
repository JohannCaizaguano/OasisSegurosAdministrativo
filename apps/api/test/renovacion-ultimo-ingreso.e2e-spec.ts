import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { FORMATO_NUMERO_POLIZA } from '@oasis/shared';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { crearPolizaDePrueba } from './polizas-de-prueba';

/**
 * HU-62 y HU-68 de punta a punta:
 * - Login actualiza `ultimoIngresoEn` y `GET /usuarios?ordenarPor=ultimoIngresoEn&direccion=desc`
 *   ordena del ingreso más reciente al más antiguo.
 * - `POST /polizas/:id/renovar` crea una póliza `VIGENTE` con correlativo `POL-AAAA-NNNNN`, cuota
 *   inicial única y enlace recíproco (`polizaAnterior` / `renovacion`), y rechaza renovar dos veces
 *   o renovar una póliza `CANCELADA`.
 */
describe('Último ingreso y renovación de pólizas (e2e, HU-62, HU-68)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let contadorIp = 0;

  const usuariosCreados: string[] = [];
  const polizasCreadas: string[] = [];

  function ip(): string {
    contadorIp += 1;
    return `198.19.68.${(contadorIp % 250) + 1}`;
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
  });

  afterAll(async () => {
    if (polizasCreadas.length > 0) {
      // Eliminar primero las renovaciones (tienen FK polizaAnteriorId) y luego las originales.
      await prisma.cuota.deleteMany({ where: { polizaId: { in: polizasCreadas } } });
      await prisma.poliza.deleteMany({
        where: { id: { in: polizasCreadas }, polizaAnteriorId: { not: null } },
      });
      await prisma.poliza.deleteMany({ where: { id: { in: polizasCreadas } } });
    }
    if (usuariosCreados.length > 0) {
      // BitacoraAuditoria es de solo inserción (RN-17); desactivamos las cuentas de prueba.
      await prisma.usuario.updateMany({
        where: { id: { in: usuariosCreados } },
        data: { activo: false },
      });
    }
    await app?.close();
  });

  it('1. login actualiza ultimoIngresoEn y GET /usuarios ordena por ultimoIngresoEn desc (HU-62)', async () => {
    const sufijo = randomUUID().slice(0, 8);
    const password = 'K9#mP2$vL8!qR4@xW7';
    const passwordHash = await hash(password);

    const primero = await prisma.usuario.create({
      data: {
        email: `ingreso.a.${sufijo}@example.com`,
        passwordHash,
        nombre: 'Ingreso Primero',
        rol: 'OPERADOR',
        politicaVersion: '1.0',
        politicaAceptadaEn: new Date(),
      },
    });
    const segundo = await prisma.usuario.create({
      data: {
        email: `ingreso.b.${sufijo}@example.com`,
        passwordHash,
        nombre: 'Ingreso Segundo',
        rol: 'OPERADOR',
        politicaVersion: '1.0',
        politicaAceptadaEn: new Date(),
      },
    });
    usuariosCreados.push(primero.id, segundo.id);

    await login(primero.email, password);
    await esperar(50);
    await login(segundo.email, password);

    const listado = await como(
      tokenAdmin,
      'get',
      '/api/v1/usuarios?page=1&pageSize=100&ordenarPor=ultimoIngresoEn&direccion=desc',
    ).expect(200);

    const filas = listado.body.data as Array<{ id: string; ultimoIngresoEn: string | null }>;
    const idxPrimero = filas.findIndex((u) => u.id === primero.id);
    const idxSegundo = filas.findIndex((u) => u.id === segundo.id);

    expect(idxPrimero).toBeGreaterThanOrEqual(0);
    expect(idxSegundo).toBeGreaterThanOrEqual(0);
    expect(filas[idxPrimero].ultimoIngresoEn).toEqual(expect.any(String));
    expect(filas[idxSegundo].ultimoIngresoEn).toEqual(expect.any(String));
    expect(idxSegundo).toBeLessThan(idxPrimero);
    expect(Date.parse(filas[idxSegundo].ultimoIngresoEn!)).toBeGreaterThan(
      Date.parse(filas[idxPrimero].ultimoIngresoEn!),
    );
  });

  it('2. POST /polizas/:id/renovar genera nueva póliza con correlativo, cuota inicial y enlace recíproco (HU-68)', async () => {
    const originalId = await crearPolizaDePrueba(prisma, {
      prima: '420.00',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-12-31',
    });
    polizasCreadas.push(originalId);

    const original = await prisma.poliza.update({
      where: { id: originalId },
      data: {
        cobertura: 'Cobertura integral original',
        condiciones: 'Deducible 10%',
        bienAsegurado: 'Vehículo sedán 2025',
      },
    });

    const renovada = await como(tokenOperador, 'post', `/api/v1/polizas/${originalId}/renovar`)
      .send({
        fechaInicio: '2027-01-01',
        fechaFin: '2027-12-31',
        primaTotal: '450.00',
      })
      .expect(201);

    const nuevaId = renovada.body.id as string;
    polizasCreadas.push(nuevaId);

    expect(renovada.body.numero).toMatch(FORMATO_NUMERO_POLIZA);
    expect(renovada.body.estado).toBe('VIGENTE');
    expect(Number(renovada.body.primaTotal)).toBe(450);
    expect(renovada.body.cobertura).toBe('Cobertura integral original');
    expect(renovada.body.bienAsegurado).toBe('Vehículo sedán 2025');
    expect(renovada.body.polizaAnterior).toEqual({ id: original.id, numero: original.numero });
    expect(renovada.body.renovacion).toBeNull();

    // Cuota inicial creada en la misma transacción.
    const cuotas = await como(tokenOperador, 'get', `/api/v1/polizas/${nuevaId}/cuotas`).expect(
      200,
    );
    expect(cuotas.body).toHaveLength(1);
    expect(cuotas.body[0]).toMatchObject({ numero: 1, valor: '450.00' });

    // Enlace recíproco visible al consultar la póliza original.
    const originalConsultada = await como(
      tokenOperador,
      'get',
      `/api/v1/polizas/${originalId}`,
    ).expect(200);
    expect(originalConsultada.body.renovacion).toEqual({
      id: nuevaId,
      numero: renovada.body.numero,
    });

    // Segunda renovación sobre la misma póliza → 409 POLIZA_YA_RENOVADA.
    const duplicada = await como(tokenOperador, 'post', `/api/v1/polizas/${originalId}/renovar`)
      .send({
        fechaInicio: '2028-01-01',
        fechaFin: '2028-12-31',
        primaTotal: '460.00',
      })
      .expect(409);
    expect(duplicada.body.details).toMatchObject({ motivo: 'POLIZA_YA_RENOVADA' });

    // Póliza CANCELADA no se puede renovar → 422 POLIZA_NO_RENOVABLE.
    const canceladaId = await crearPolizaDePrueba(prisma, {
      prima: '300.00',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-12-31',
    });
    polizasCreadas.push(canceladaId);
    await prisma.poliza.update({ where: { id: canceladaId }, data: { estado: 'CANCELADA' } });

    const noRenovable = await como(tokenOperador, 'post', `/api/v1/polizas/${canceladaId}/renovar`)
      .send({
        fechaInicio: '2027-01-01',
        fechaFin: '2027-12-31',
        primaTotal: '320.00',
      })
      .expect(422);
    expect(noRenovable.body.details).toMatchObject({ motivo: 'POLIZA_NO_RENOVABLE' });
  });
});
