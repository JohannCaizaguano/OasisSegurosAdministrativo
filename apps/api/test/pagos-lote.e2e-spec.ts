import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { crearPolizaDePrueba } from './polizas-de-prueba';

/**
 * E2E de HU-71 (validación de pagos en lote): valida un lote completo emitiendo recibos y
 * registrando bitácora individual por pago, y maneja lotes parciales donde pagos con errores de
 * dominio (`MONTO_SUPERA_SALDO`, `POLIZA_NO_VIGENTE`) no detienen a los válidos.
 */
describe('Validación de pagos en lote HU-71 (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenOperador: string;
  let contadorIp = 0;

  function ip(): string {
    contadorIp += 1;
    return `203.0.113.${(contadorIp % 250) + 1}`;
  }

  function comoOperador(metodo: 'get' | 'post' | 'patch', ruta: string) {
    return request(app.getHttpServer())
      [metodo](ruta)
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${tokenOperador}`);
  }

  async function registrarPago(polizaId: string, monto: string): Promise<string> {
    const respuesta = await comoOperador('post', '/api/v1/pagos')
      .send({
        polizaId,
        monto,
        fechaPago: fechaEnGuayaquil(new Date()),
        metodo: 'TRANSFERENCIA',
        referencia: `LOTE-${randomUUID()}`,
      })
      .expect(201);
    return respuesta.body.id as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();

    prisma = app.get(PrismaService);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: 'operador@oasis.com', password: 'Operador.Oasis1' })
      .expect(200);
    tokenOperador = login.body.accessToken as string;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('valida un lote exitoso, emite sus recibos y escribe bitácora VALIDAR por cada pago (HU-71)', async () => {
    const polizaId = await crearPolizaDePrueba(prisma, { prima: '500.00' });
    const pago1 = await registrarPago(polizaId, '100.00');
    const pago2 = await registrarPago(polizaId, '150.00');

    const respuesta = await comoOperador('post', '/api/v1/pagos/validar-lote')
      .send({ pagoIds: [pago1, pago2], confirmado: true })
      .expect(200);

    expect(respuesta.body.fallidos).toEqual([]);
    expect(respuesta.body.validados).toHaveLength(2);
    expect(respuesta.body.validados).toEqual([
      expect.objectContaining({
        pagoId: pago1,
        reciboId: expect.any(String),
        codigo: expect.stringMatching(/^RC-/),
      }),
      expect.objectContaining({
        pagoId: pago2,
        reciboId: expect.any(String),
        codigo: expect.stringMatching(/^RC-/),
      }),
    ]);

    for (const item of respuesta.body.validados as Array<{
      pagoId: string;
      reciboId: string;
      codigo: string;
    }>) {
      const pagoEnBase = await prisma.pago.findUniqueOrThrow({ where: { id: item.pagoId } });
      expect(pagoEnBase.estado).toBe('VALIDADO');

      const reciboEnBase = await prisma.recibo.findUniqueOrThrow({ where: { id: item.reciboId } });
      expect(reciboEnBase.codigo).toBe(item.codigo);
      expect(reciboEnBase.estado).toBe('PENDIENTE_ANCLAJE');

      const filaBitacora = await prisma.bitacoraAuditoria.findFirst({
        where: { accion: 'VALIDAR', entidad: 'Pago', entidadId: item.pagoId },
        orderBy: { creadoEn: 'desc' },
      });
      expect(filaBitacora).not.toBeNull();
      expect(filaBitacora?.detalle).toMatchObject({ lote: true, reciboCodigo: item.codigo });
    }
  });

  it('procesa un lote parcial sin detener a los válidos cuando otro supera saldo o tiene póliza vencida (HU-71)', async () => {
    const polizaSaldo = await crearPolizaDePrueba(prisma, { prima: '100.00' });
    const pagoValido1 = await registrarPago(polizaSaldo, '80.00');
    const pagoSuperaSaldo = await registrarPago(polizaSaldo, '50.00');

    const polizaVencida = await crearPolizaDePrueba(prisma, { prima: '200.00' });
    const pagoPolizaVencida = await registrarPago(polizaVencida, '40.00');
    await comoOperador('post', `/api/v1/polizas/${polizaVencida}/estado`)
      .send({ estado: 'VENCIDA' })
      .expect(200);

    const polizaValida2 = await crearPolizaDePrueba(prisma, { prima: '200.00' });
    const pagoValido2 = await registrarPago(polizaValida2, '60.00');

    const respuesta = await comoOperador('post', '/api/v1/pagos/validar-lote')
      .send({
        pagoIds: [pagoValido1, pagoSuperaSaldo, pagoPolizaVencida, pagoValido2],
        confirmado: true,
      })
      .expect(200);

    expect(
      (respuesta.body.validados as Array<{ pagoId: string }>).map((item) => item.pagoId),
    ).toEqual([pagoValido1, pagoValido2]);

    expect(respuesta.body.fallidos).toEqual([
      expect.objectContaining({
        pagoId: pagoSuperaSaldo,
        motivo: 'MONTO_SUPERA_SALDO',
        mensaje: expect.any(String),
      }),
      expect.objectContaining({
        pagoId: pagoPolizaVencida,
        motivo: 'POLIZA_NO_VIGENTE',
        mensaje: expect.any(String),
      }),
    ]);

    const estados = await prisma.pago.findMany({
      where: { id: { in: [pagoValido1, pagoSuperaSaldo, pagoPolizaVencida, pagoValido2] } },
      select: { id: true, estado: true },
    });
    const porId = Object.fromEntries(estados.map((p) => [p.id, p.estado]));
    expect(porId[pagoValido1]).toBe('VALIDADO');
    expect(porId[pagoValido2]).toBe('VALIDADO');
    expect(porId[pagoSuperaSaldo]).toBe('REGISTRADO');
    expect(porId[pagoPolizaVencida]).toBe('REGISTRADO');
  });
});
