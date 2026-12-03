import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { readFileSync } from 'node:fs';
import type { Response as RespuestaHttp } from 'supertest';
import { join } from 'node:path';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

const FIXTURES = join(__dirname, 'fixtures');
const CLIENTE_IMPORTADO = '1704242427';
const POLIZA_IMPORTADA = 'POL-IMP-T21-001';

function fixture(nombre: string): Buffer {
  return readFileSync(join(FIXTURES, nombre));
}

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
 * HU-34 y D9–D11 de punta a punta: plantillas .xlsx/.csv, vista previa con válidas y errores por
 * fila/columna, confirmación con resumen y bitácora, límites de 5 MB y 5 000 filas, y «Ya existe».
 * Los datos de la prueba se limpian al empezar y al terminar.
 */
describe('Importación de clientes y pólizas (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let contadorIp = 0;
  const sufijo = Date.now();
  const idsImportacion: string[] = [];
  let ventanaVistaPrevia: { id: string } | undefined;

  function ip(): string {
    contadorIp += 1;
    return `203.0.113.${(contadorIp % 250) + 1}`;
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

  function subir(token: string, tipo: string, contenido: Buffer, nombre: string) {
    return como(token, 'post', '/api/v1/importaciones/vista-previa')
      .field('tipo', tipo)
      .attach('archivo', contenido, { filename: nombre });
  }

  async function limpiarDatos(): Promise<void> {
    await prisma.cuota.deleteMany({ where: { poliza: { numero: POLIZA_IMPORTADA } } });
    await prisma.poliza.deleteMany({ where: { numero: POLIZA_IMPORTADA } });
    await prisma.cliente.deleteMany({ where: { identificacion: CLIENTE_IMPORTADO } });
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
    await limpiarDatos();
  });

  afterAll(async () => {
    for (const id of idsImportacion) {
      await prisma.importacion.deleteMany({ where: { id } });
    }
    await limpiarDatos();
    await app?.close();
  });

  it('1. descarga la plantilla de clientes en .xlsx con MIME y firma ZIP (HU-34.1, D11)', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      '/api/v1/importaciones/plantillas/CLIENTES?formato=xlsx',
    )
      .buffer(true)
      .parse(parserBinario)
      .expect(200);

    expect(respuesta.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(respuesta.headers['content-disposition']).toContain('plantilla-clientes.xlsx');
    const cuerpo = respuesta.body as Buffer;
    expect(cuerpo.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  });

  it('2. descarga la plantilla de pólizas en CSV con sus encabezados (HU-34.1, HU-34.5)', async () => {
    const respuesta = await como(
      tokenOperador,
      'get',
      '/api/v1/importaciones/plantillas/POLIZAS?formato=csv',
    )
      .buffer(true)
      .parse(parserBinario)
      .expect(200);

    expect(respuesta.headers['content-type']).toContain('text/csv');
    expect(respuesta.headers['content-disposition']).toContain('plantilla-polizas.csv');
    const texto = (respuesta.body as Buffer).toString('utf8');
    expect(texto.split('\n')[0]).toBe(
      'numero,identificacionCliente,rucAseguradora,ramo,primaTotal,fechaInicio,fechaFin,numeroCuotas,cobertura,condiciones',
    );
  });

  it('3. un tipo de plantilla desconocido → 400', async () => {
    await como(tokenAdmin, 'get', '/api/v1/importaciones/plantillas/PAGOS').expect(400);
  });

  it('4. vista previa del .xlsx: válidas normalizadas y errores por fila y columna (HU-34.2, HU-34.3)', async () => {
    const respuesta = await subir(
      tokenAdmin,
      'CLIENTES',
      fixture('clientes-importacion.xlsx'),
      'clientes-importacion.xlsx',
    ).expect(200);

    ventanaVistaPrevia = respuesta.body as { id: string };
    expect(respuesta.body.total).toBe(3);
    expect(respuesta.body.validas).toEqual([
      expect.objectContaining({
        tipoIdentificacion: 'CEDULA',
        identificacion: CLIENTE_IMPORTADO,
        nombres: 'Importada',
        apellidos: 'Fixture',
        email: 'importada.fixture.t21@example.com',
        telefono: '0991234567',
      }),
    ]);
    expect(respuesta.body.errores).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fila: 3, columna: 'identificacion' }),
        expect.objectContaining({ fila: 4, columna: 'email' }),
      ]),
    );
    for (const error of respuesta.body.errores as Array<{ mensaje: string }>) {
      expect(error.mensaje.length).toBeGreaterThan(0);
    }
  });

  it('5. confirmación: importa solo las válidas, resume y deja la bitácora IMPORTAR (HU-34.4, D10)', async () => {
    const confirmada = await como(
      tokenAdmin,
      'post',
      `/api/v1/importaciones/${ventanaVistaPrevia?.id ?? ''}/confirmar`,
    )
      .send({ confirmado: true })
      .expect(200);
    idsImportacion.push(confirmada.body.id as string);

    expect(confirmada.body).toMatchObject({
      tipo: 'CLIENTES',
      archivoNombre: 'clientes-importacion.xlsx',
      totalFilas: 3,
      importadas: 1,
      conError: 2,
    });
    expect(confirmada.body.resumen.errores).toHaveLength(2);

    const cliente = await prisma.cliente.findUniqueOrThrow({
      where: { identificacion: CLIENTE_IMPORTADO },
    });
    expect(cliente).toMatchObject({
      nombres: 'Importada',
      email: 'importada.fixture.t21@example.com',
      activo: true,
    });
    expect(cliente.busqueda).toContain('importada');

    const bitacora = await prisma.bitacoraAuditoria.findFirst({
      where: {
        accion: 'IMPORTAR',
        entidad: 'Importacion',
        entidadId: confirmada.body.id as string,
      },
    });
    expect(bitacora).not.toBeNull();

    // D10: la vista previa es de un solo uso.
    await como(
      tokenAdmin,
      'post',
      `/api/v1/importaciones/${ventanaVistaPrevia?.id ?? ''}/confirmar`,
    )
      .send({ confirmado: true })
      .expect(404);
  });

  it('6. una identificación que ya existe es error «Ya existe», no una actualización (D10)', async () => {
    const respuesta = await subir(
      tokenAdmin,
      'CLIENTES',
      fixture('clientes-ya-existe.csv'),
      'clientes-ya-existe.csv',
    ).expect(200);

    expect(respuesta.body.total).toBe(1);
    expect(respuesta.body.validas).toEqual([]);
    expect(respuesta.body.errores).toEqual([
      {
        fila: 2,
        columna: 'identificacion',
        mensaje: 'Ya existe un cliente con esta identificación',
      },
    ]);
  });

  it('7. pólizas: confirma la válida con su plan de cuotas y reporta la fila sin cliente (HU-34.5, D11)', async () => {
    const vista = await subir(
      tokenOperador,
      'POLIZAS',
      fixture('polizas-importacion.csv'),
      'polizas-importacion.csv',
    ).expect(200);

    expect(vista.body.total).toBe(2);
    expect(vista.body.validas).toEqual([
      expect.objectContaining({
        numero: POLIZA_IMPORTADA,
        identificacionCliente: '1710034065',
        ramo: 'VIDA',
        primaTotal: '1200.00',
        fechaInicio: '2027-01-01',
        fechaFin: '2027-12-31',
        numeroCuotas: 2,
        cobertura: 'Cobertura de prueba T21',
        condiciones: 'Condiciones de prueba T21',
      }),
    ]);
    expect(vista.body.errores).toEqual([
      expect.objectContaining({
        fila: 3,
        columna: 'identificacionCliente',
        mensaje: 'No existe un cliente con esta identificación',
      }),
    ]);

    const confirmada = await como(
      tokenOperador,
      'post',
      `/api/v1/importaciones/${vista.body.id as string}/confirmar`,
    )
      .send({ confirmado: true })
      .expect(200);
    idsImportacion.push(confirmada.body.id as string);
    expect(confirmada.body).toMatchObject({ tipo: 'POLIZAS', importadas: 1, conError: 1 });

    const poliza = await prisma.poliza.findUniqueOrThrow({
      where: { numero: POLIZA_IMPORTADA },
      include: { cuotas: { orderBy: { numero: 'asc' } } },
    });
    expect(poliza).toMatchObject({
      cobertura: 'Cobertura de prueba T21',
      condiciones: 'Condiciones de prueba T21',
    });
    expect(Number(poliza.primaTotal)).toBe(1200);
    expect(poliza.cuotas).toHaveLength(2);
    expect(poliza.cuotas.map((cuota) => Number(cuota.valor))).toEqual([600, 600]);

    const segundo = await subir(
      tokenOperador,
      'POLIZAS',
      fixture('polizas-importacion.csv'),
      'polizas-importacion.csv',
    ).expect(200);
    expect(segundo.body.errores).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fila: 2,
          columna: 'numero',
          mensaje: 'Ya existe una póliza con este número',
        }),
      ]),
    );
  });

  it('8. más de 5 000 filas → 422 DEMASIADAS_FILAS (HU-34.6, D9)', async () => {
    const cabecera = 'tipoIdentificacion,identificacion,nombres,apellidos,email';
    const filas = Array.from({ length: 5_001 }, (_, indice) => {
      const identificacion = cedulaValida(sufijo + 10_000 + indice);
      return `CEDULA,${identificacion},Masiva${indice},Filas,masiva.${sufijo}.${indice}@example.com`;
    });
    const contenido = Buffer.from([cabecera, ...filas].join('\n'), 'utf8');

    const respuesta = await subir(tokenAdmin, 'CLIENTES', contenido, 'masiva.csv').expect(422);
    expect(respuesta.body).toMatchObject({
      code: 'REGLA_NEGOCIO',
      details: { motivo: 'DEMASIADAS_FILAS', maximo: 5_000 },
    });
  });

  it('9. un archivo de 5 MB + 1 byte → 413 (HU-34.6, D9)', async () => {
    const contenido = Buffer.alloc(5 * 1024 * 1024 + 1, 0x61);

    const respuesta = await subir(tokenAdmin, 'CLIENTES', contenido, 'grande.csv');
    expect(respuesta.status).toBe(413);
  });

  it('10. sin archivo → 400 y el CLIENTE no importa → 403', async () => {
    const sinArchivo = await como(tokenAdmin, 'post', '/api/v1/importaciones/vista-previa')
      .field('tipo', 'CLIENTES')
      .expect(400);
    expect(sinArchivo.body.code).toBe('VALIDACION');

    const sesion = await login('cliente@oasis.com', 'Cliente.Oasis1');
    await subir(sesion, 'CLIENTES', fixture('clientes-ya-existe.csv'), 'x.csv').expect(403);
  });
});
