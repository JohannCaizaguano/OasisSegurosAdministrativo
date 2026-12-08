import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import type { Response as RespuestaHttp } from 'supertest';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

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
 * HU-85 (Ola I6): exportación de la bitácora a CSV para Excel en español, con los filtros del
 * listado, las acciones sin usuario como «Sistema» y solo para el ADMIN.
 */
describe('Exportación de la bitácora (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let tokenAdmin: string;
  let tokenOperador: string;
  let contadorIp = 0;
  const sufijo = Date.now();

  function ip(): string {
    contadorIp += 1;
    return `198.20.4.${(contadorIp % 250) + 1}`;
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

  const entidadId = `sistema-${sufijo}`;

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

    // Una acción del sistema sin usuario: el CSV debe rotularla «Sistema» (HU-85).
    await prisma.bitacoraAuditoria.create({
      data: {
        usuarioId: null,
        accion: 'EJECUTAR',
        entidad: 'TareaSistema',
        entidadId,
        ip: '10.99.0.1',
        detalle: { origen: 'sistema', tarea: 'vencimiento-cuotas' },
      },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('el ADMIN exporta CSV con BOM, punto y coma, los filtros aplicados y «Sistema» sin usuario', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      `/api/v1/bitacora/exportar?entidad=TareaSistema&entidadId=${entidadId}`,
    )
      .buffer(true)
      .parse(parserTexto)
      .expect(200);

    expect(respuesta.headers['content-type']).toContain('text/csv');
    expect(respuesta.headers['content-disposition']).toBe('attachment; filename="bitacora.csv"');

    const cuerpo = respuesta.body as Buffer;
    expect(cuerpo.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));

    const lineas = cuerpo
      .toString('utf8')
      .replace(/^\uFEFF/, '')
      .split('\r\n');
    expect(lineas[0]).toBe('Fecha;Usuario;Acción;Entidad;Entidad ID;IP;Detalle');
    expect(lineas).toHaveLength(2);
    expect(lineas[1]).toContain(';Sistema;EJECUTAR;TareaSistema;');
    expect(lineas[1]).toContain(`;${entidadId};`);
    expect(lineas[1]).toContain('10.99.0.1');
  });

  it('respeta los filtros del listado: un rango sin filas deja solo el encabezado', async () => {
    const respuesta = await como(
      tokenAdmin,
      'get',
      '/api/v1/bitacora/exportar?accion=INICIAR_SESION&desde=2000-01-01&hasta=2000-01-02',
    )
      .buffer(true)
      .parse(parserTexto)
      .expect(200);

    const lineas = (respuesta.body as Buffer)
      .toString('utf8')
      .replace(/^\uFEFF/, '')
      .split('\r\n');
    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toBe('Fecha;Usuario;Acción;Entidad;Entidad ID;IP;Detalle');
  });

  it('el OPERADOR no exporta la bitácora', async () => {
    await como(tokenOperador, 'get', '/api/v1/bitacora/exportar').expect(403);
  });
});
