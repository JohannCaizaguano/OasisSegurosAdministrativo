import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type { Response as RespuestaHttp } from 'supertest';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { cedulaValida } from './identificaciones';

/** supertest no elige parser para text/csv: se acumulan los trozos tal cual llegan. */
function parserTexto(
  res: RespuestaHttp,
  callback: (error: Error | null, body?: Buffer) => void,
): void {
  const trozos: Buffer[] = [];
  res.on('data', (trozo: Buffer) => trozos.push(trozo));
  res.on('end', () => callback(null, Buffer.concat(trozos)));
}

/**
 * HU-80 (Ola I6): historial paginado de importaciones con sus totales y descarga del CSV con solo
 * las filas fallidas. Una importación inexistente responde 404.
 */
describe('Historial de importaciones y CSV de errores (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let contadorIp = 0;
  const sufijo = Date.now();
  const identificacionValida = cedulaValida(sufijo + 300);
  let importacionId: string;

  function ip(): string {
    contadorIp += 1;
    return `198.20.5.${(contadorIp % 250) + 1}`;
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

  function csvDePrueba(): Buffer {
    const cabecera = 'tipoIdentificacion,identificacion,nombres,apellidos,email';
    const filas = [
      `CEDULA,${identificacionValida},Importada,Historial,historial.${sufijo}@example.com`,
      `CEDULA,${cedulaValida(sufijo + 301)},Mala,Email,correo-invalido`,
      `CEDULA,123,Mala,Identificacion,mala.ident.${sufijo}@example.com`,
    ];
    return Buffer.from([cabecera, ...filas].join('\n'), 'utf8');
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

    const vista = await como(tokenOperador, 'post', '/api/v1/importaciones/vista-previa')
      .field('tipo', 'CLIENTES')
      .attach('archivo', csvDePrueba(), { filename: `historial-${sufijo}.csv` })
      .expect(200);
    expect(vista.body).toMatchObject({ total: 3, validas: expect.any(Array) });

    const confirmada = await como(
      tokenOperador,
      'post',
      `/api/v1/importaciones/${vista.body.id as string}/confirmar`,
    )
      .send({ confirmado: true })
      .expect(200);
    importacionId = confirmada.body.id as string;
  });

  afterAll(async () => {
    if (importacionId) {
      await prisma.importacion.deleteMany({ where: { id: importacionId } });
    }
    await prisma.cliente.deleteMany({ where: { identificacion: identificacionValida } });
    await app?.close();
  });

  it('el historial pagina, filtra por tipo y trae el resumen de cada importación', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      '/api/v1/importaciones?page=1&pageSize=10&tipo=CLIENTES',
    ).expect(200);

    expect(respuesta.body.meta).toMatchObject({
      page: 1,
      pageSize: 10,
      total: expect.any(Number),
      totalPages: expect.any(Number),
    });
    const filas = respuesta.body.data as Array<{
      id: string;
      tipo: string;
      nombreArchivo: string;
      totalFilas: number;
      exitosas: number;
      fallidas: number;
      usuarioNombre: string;
    }>;
    expect(filas.length).toBeGreaterThanOrEqual(1);
    for (const fila of filas) {
      expect(fila.tipo).toBe('CLIENTES');
      expect(typeof fila.usuarioNombre).toBe('string');
    }

    const nuestra = filas.find((fila) => fila.id === importacionId);
    expect(nuestra).toMatchObject({
      nombreArchivo: `historial-${sufijo}.csv`,
      totalFilas: 3,
      exitosas: 1,
      fallidas: 2,
    });
  });

  it('el CSV de errores trae BOM, punto y coma y solo las filas fallidas', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      `/api/v1/importaciones/${importacionId}/errores.csv`,
    )
      .buffer(true)
      .parse(parserTexto)
      .expect(200);

    expect(respuesta.headers['content-type']).toContain('text/csv');
    expect(respuesta.headers['content-disposition']).toBe(
      `attachment; filename="errores-historial-${sufijo}.csv"`,
    );

    const cuerpo = respuesta.body as Buffer;
    expect(cuerpo.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    const lineas = cuerpo
      .toString('utf8')
      .replace(/^\uFEFF/, '')
      .split('\r\n');
    expect(lineas[0]).toBe('Fila;Columna;Mensaje');
    expect(lineas).toHaveLength(3);
    expect(lineas[1]?.split(';')[0]).toBe('3');
    expect(lineas[2]?.split(';')[0]).toBe('4');
  });

  it('una importación inexistente responde 404', async () => {
    await como(
      tokenAdmin,
      'get',
      '/api/v1/importaciones/00000000-0000-4000-8000-000000000000/errores.csv',
    ).expect(404);
  });
});
