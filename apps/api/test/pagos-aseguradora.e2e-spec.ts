import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { fechaEnGuayaquil } from '@oasis/shared';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import type { Response as RespuestaHttp } from 'supertest';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

/** supertest no elige parser para .xlsx: se acumulan los trozos tal cual llegan. */
function parserBinario(
  res: RespuestaHttp,
  callback: (error: Error | null, body?: Buffer) => void,
): void {
  const trozos: Buffer[] = [];
  res.on('data', (trozo: Buffer) => trozos.push(trozo));
  res.on('end', () => callback(null, Buffer.concat(trozos)));
}

/**
 * HU-50 (D2 y D3): carga de pagos notificados por la aseguradora de punta a punta:
 * plantilla `PAGOS_ASEGURADORA`, vista previa con filas válidas, ambigua (`candidatas`) y errores
 * RN-22 / RN-02 / RN-23, confirmación con `resoluciones` creando pagos `REGISTRADO` con método
 * `DEBITO_BANCARIO`, `POST /importaciones/:id/validar-pagos` con avance parcial (`validados` y
 * `fallidos`), y verificación en bitácora (`IMPORTAR` y `VALIDAR_CARGA`).
 */
describe('Pagos notificados por aseguradora (e2e, HU-50)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenOperador: string;
  let contadorIp = 0;

  let aseguradoraId: string;
  let clienteId: string;
  let identificacionCliente: string;
  let polizaVehiculosId: string;
  let polizaVida1Id: string;
  let polizaVida2Id: string;
  let referenciaDuplicadaBd: string;
  let vistaPreviaId: string;
  let importacionId: string;
  let pagoValidoId: string;
  let pagoFallidoId: string;

  function ip(): string {
    contadorIp += 1;
    return `198.19.50.${(contadorIp % 250) + 1}`;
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

    tokenOperador = await login('operador@oasis.com', 'Operador.Oasis1');

    const semilla = Math.trunc(Date.now() % 1_000_000);
    identificacionCliente = cedulaValida(semilla + 7711);
    const sufijo = randomUUID().slice(0, 8);

    const aseguradora = await prisma.aseguradora.findFirstOrThrow({ where: { activo: true } });
    aseguradoraId = aseguradora.id;

    const ramoVehiculos = await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VEHICULOS' } });
    const ramoVida = await prisma.ramo.findUniqueOrThrow({ where: { codigo: 'VIDA' } });
    const metodoDebito = await prisma.metodoPago.findUniqueOrThrow({
      where: { codigo: 'DEBITO_BANCARIO' },
    });

    const cliente = await prisma.cliente.create({
      data: {
        tipoPersona: 'NATURAL',
        tipoIdentificacion: 'CEDULA',
        identificacion: identificacionCliente,
        nombres: 'Lucía',
        apellidos: `Aseguradora ${sufijo}`,
        email: `aseg.${sufijo}@example.com`,
      },
    });
    clienteId = cliente.id;

    const hoy = new Date();
    const inicio = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
    const fin = new Date(Date.UTC(hoy.getUTCFullYear() + 1, hoy.getUTCMonth(), 0));

    // Póliza única en VEHICULOS con prima 100.00 (para fila válida, RN-22 y RN-02).
    const polizaVehiculos = await prisma.poliza.create({
      data: {
        numero: `POL-HU50-V-${sufijo}`,
        clienteId,
        aseguradoraId,
        ramoId: ramoVehiculos.id,
        primaTotal: '100.00',
        fechaInicio: inicio,
        fechaFin: fin,
        estado: 'VIGENTE',
        cuotas: { create: { numero: 1, valor: '100.00', fechaVencimiento: inicio } },
      },
    });
    polizaVehiculosId = polizaVehiculos.id;

    // Pago previo en BD para provocar RN-22 (referencia duplicada).
    referenciaDuplicadaBd = `DEB-DUP-${sufijo}`;
    await prisma.pago.create({
      data: {
        polizaId: polizaVehiculosId,
        monto: '10.00',
        fechaPago: hoy,
        metodoPagoId: metodoDebito.id,
        referencia: referenciaDuplicadaBd,
        estado: 'REGISTRADO',
      },
    });

    // Dos pólizas vigentes en VIDA para provocar ambigüedad (RN-23 con `candidatas`).
    const polizaVida1 = await prisma.poliza.create({
      data: {
        numero: `POL-HU50-D1-${sufijo}`,
        clienteId,
        aseguradoraId,
        ramoId: ramoVida.id,
        primaTotal: '150.00',
        fechaInicio: inicio,
        fechaFin: fin,
        estado: 'VIGENTE',
        cuotas: { create: { numero: 1, valor: '150.00', fechaVencimiento: inicio } },
      },
    });
    polizaVida1Id = polizaVida1.id;

    const polizaVida2 = await prisma.poliza.create({
      data: {
        numero: `POL-HU50-D2-${sufijo}`,
        clienteId,
        aseguradoraId,
        ramoId: ramoVida.id,
        primaTotal: '180.00',
        fechaInicio: inicio,
        fechaFin: fin,
        estado: 'VIGENTE',
        cuotas: { create: { numero: 1, valor: '180.00', fechaVencimiento: inicio } },
      },
    });
    polizaVida2Id = polizaVida2.id;
  });

  afterAll(async () => {
    const polizaIds = [polizaVehiculosId, polizaVida1Id, polizaVida2Id].filter(Boolean);
    if (polizaIds.length > 0) {
      await prisma.recibo.deleteMany({ where: { pago: { polizaId: { in: polizaIds } } } });
      await prisma.aplicacionPago.deleteMany({ where: { polizaId: { in: polizaIds } } });
      await prisma.pago.deleteMany({ where: { polizaId: { in: polizaIds } } });
      await prisma.cuota.deleteMany({ where: { polizaId: { in: polizaIds } } });
      await prisma.poliza.deleteMany({ where: { id: { in: polizaIds } } });
    }
    if (importacionId) {
      await prisma.importacion.deleteMany({ where: { id: importacionId } });
    }
    if (clienteId) {
      await prisma.cliente.deleteMany({ where: { id: clienteId } });
    }
    await app?.close();
  });

  it('1. descarga la plantilla PAGOS_ASEGURADORA en .xlsx y .csv', async () => {
    const xlsx = await como(
      tokenOperador,
      'get',
      '/api/v1/importaciones/plantillas/PAGOS_ASEGURADORA?formato=xlsx',
    )
      .buffer(true)
      .parse(parserBinario)
      .expect(200);

    expect(xlsx.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(xlsx.headers['content-disposition']).toContain('plantilla-pagos-aseguradora.xlsx');
    expect((xlsx.body as Buffer).subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));

    const csv = await como(
      tokenOperador,
      'get',
      '/api/v1/importaciones/plantillas/PAGOS_ASEGURADORA?formato=csv',
    )
      .buffer(true)
      .parse(parserBinario)
      .expect(200);

    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('plantilla-pagos-aseguradora.csv');
    expect((csv.body as Buffer).toString('utf8').split('\n')[0]).toBe(
      'identificacionCliente,ramo,fechaCobro,monto,referencia',
    );
  });

  it('2. vista previa detecta fila válida, ambigua (candidatas) y errores RN-22, RN-02 y RN-23', async () => {
    const hoy = fechaEnGuayaquil(new Date());
    const sufijo = randomUUID().slice(0, 6);
    const clienteInexistente = cedulaValida(Math.trunc(Date.now() % 1_000_000) + 9981);

    // Fila 2: válida única (VEHICULOS, saldo 100.00 - 0 validados = 100.00; monto 40.00).
    // Fila 3: ambigua (VIDA tiene 2 pólizas vigentes -> candidatas).
    // Fila 4: error RN-22 (referencia duplicada en BD).
    // Fila 5: error RN-02 (acumulado 40.00 + 80.00 = 120.00 > saldo 100.00).
    // Fila 6: error RN-23 (cliente inexistente).
    const csv = [
      'identificacionCliente,ramo,fechaCobro,monto,referencia',
      `${identificacionCliente},VEHICULOS,${hoy},40.00,DEB-OK1-${sufijo}`,
      `${identificacionCliente},VIDA,${hoy},55.00,DEB-AMB-${sufijo}`,
      `${identificacionCliente},VEHICULOS,${hoy},15.00,${referenciaDuplicadaBd}`,
      `${identificacionCliente},VEHICULOS,${hoy},80.00,DEB-EXC-${sufijo}`,
      `${clienteInexistente},VEHICULOS,${hoy},20.00,DEB-RN23-${sufijo}`,
    ].join('\n');

    const respuesta = await como(tokenOperador, 'post', '/api/v1/importaciones/vista-previa')
      .field('tipo', 'PAGOS_ASEGURADORA')
      .field('aseguradoraId', aseguradoraId)
      .attach('archivo', Buffer.from(csv, 'utf8'), { filename: 'notificacion-hu50.csv' })
      .expect(200);

    vistaPreviaId = respuesta.body.id as string;
    expect(respuesta.body.total).toBe(5);
    expect(respuesta.body.aseguradoraId).toBe(aseguradoraId);
    expect(respuesta.body.validas).toHaveLength(2);

    const filaAmbigua = (
      respuesta.body.validas as Array<{
        ramo: string;
        candidatas?: Array<{ id: string; numero: string }>;
      }>
    ).find((fila) => fila.ramo === 'VIDA');
    expect(filaAmbigua?.candidatas).toHaveLength(2);
    expect(filaAmbigua?.candidatas?.map((c) => c.id)).toEqual(
      expect.arrayContaining([polizaVida1Id, polizaVida2Id]),
    );

    const errores = respuesta.body.errores as Array<{
      fila: number;
      columna: string;
      mensaje: string;
    }>;
    expect(errores).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fila: 4,
          columna: 'referencia',
          mensaje: expect.stringContaining('RN-22'),
        }),
        expect.objectContaining({
          fila: 5,
          columna: 'monto',
          mensaje: expect.stringContaining('RN-02'),
        }),
        expect.objectContaining({
          fila: 6,
          columna: 'identificacionCliente',
          mensaje: expect.stringContaining('RN-23'),
        }),
      ]),
    );
  });

  it('3. confirmación aplica resoluciones, crea pagos REGISTRADO con DEBITO_BANCARIO y registra IMPORTAR en bitácora', async () => {
    const confirmada = await como(
      tokenOperador,
      'post',
      `/api/v1/importaciones/${vistaPreviaId}/confirmar`,
    )
      .send({
        confirmado: true,
        resoluciones: { '3': polizaVida1Id },
      })
      .expect(200);

    importacionId = confirmada.body.id as string;
    expect(confirmada.body).toMatchObject({
      tipo: 'PAGOS_ASEGURADORA',
      archivoNombre: 'notificacion-hu50.csv',
      totalFilas: 5,
      importadas: 2,
      conError: 3,
    });
    expect(confirmada.body.resumen.pagoIds).toHaveLength(2);

    const pagos = await prisma.pago.findMany({
      where: { importacionId },
      include: { metodoPago: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(pagos).toHaveLength(2);
    for (const pago of pagos) {
      expect(pago.estado).toBe('REGISTRADO');
      expect(pago.metodoPago.codigo).toBe('DEBITO_BANCARIO');
    }

    const pagoVehiculos = pagos.find((p) => p.polizaId === polizaVehiculosId);
    const pagoVida = pagos.find((p) => p.polizaId === polizaVida1Id);
    expect(pagoVehiculos).toBeDefined();
    expect(pagoVida).toBeDefined();
    pagoValidoId = pagoVehiculos!.id;
    pagoFallidoId = pagoVida!.id;

    const bitacoraImportar = await prisma.bitacoraAuditoria.findFirst({
      where: {
        accion: 'IMPORTAR',
        entidad: 'Importacion',
        entidadId: importacionId,
      },
    });
    expect(bitacoraImportar).not.toBeNull();
  });

  it('4. validar-pagos procesa con avance parcial (validados y fallidos) y registra VALIDAR_CARGA en bitácora', async () => {
    // Cancelar polizaVida1 antes de validar la carga para forzar un fallo controlado (RN-01).
    await prisma.poliza.update({
      where: { id: polizaVida1Id },
      data: { estado: 'CANCELADA' },
    });

    const resultado = await como(
      tokenOperador,
      'post',
      `/api/v1/importaciones/${importacionId}/validar-pagos`,
    )
      .send({ confirmado: true })
      .expect(200);

    expect(resultado.body.validados).toEqual([
      expect.objectContaining({
        pagoId: pagoValidoId,
        reciboId: expect.any(String),
        codigo: expect.stringMatching(/^RC-[0-9A-F]{12}$/),
      }),
    ]);
    expect(resultado.body.fallidos).toEqual([
      expect.objectContaining({
        pagoId: pagoFallidoId,
        motivo: expect.any(String),
        mensaje: expect.any(String),
      }),
    ]);

    const [validado, fallido] = await Promise.all([
      prisma.pago.findUniqueOrThrow({ where: { id: pagoValidoId } }),
      prisma.pago.findUniqueOrThrow({ where: { id: pagoFallidoId } }),
    ]);
    expect(validado.estado).toBe('VALIDADO');
    expect(fallido.estado).toBe('REGISTRADO');

    const bitacoraValidar = await prisma.bitacoraAuditoria.findFirst({
      where: {
        accion: 'VALIDAR_CARGA',
        entidad: 'Importacion',
        entidadId: importacionId,
      },
    });
    expect(bitacoraValidar).not.toBeNull();
  });
});
