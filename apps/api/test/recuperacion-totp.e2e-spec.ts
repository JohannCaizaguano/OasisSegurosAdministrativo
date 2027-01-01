import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { hash } from 'argon2';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import type * as OtplibModule from 'otplib';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import {
  COLA_NOTIFICACIONES_PORT,
  type ColaNotificacionesPort,
} from '../src/modules/notificaciones/application/ports/cola-notificaciones.port';
import type { CorreoAEnviar } from '../src/modules/notificaciones/domain/correo';

const cargarOtplib = (): Pick<typeof OtplibModule, 'generateSync'> => {
  const req = createRequire(__filename);
  return req('otplib') as Pick<typeof OtplibModule, 'generateSync'>;
};

/**
 * HU-31 y HU-52 de punta a punta:
 * - Recuperación por correo con respuesta neutra 202 (existente e inexistente), token de un solo
 *   uso, cierre de sesiones previas y rechazo de contraseñas débiles en español (422).
 * - Segundo factor TOTP para ADMIN: iniciar, confirmar con código real (`otplib`), login con
 *   `requiereTotp: true`, `verificar-login` con código TOTP y con código de recuperación de un
 *   solo uso, y desactivación.
 */
describe('Recuperación de contraseña y TOTP de ADMIN (e2e, HU-31, HU-52)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let contadorIp = 0;

  let operadorId: string;
  let operadorEmail: string;
  const operadorPassInicial = 'K9#mP2$vL8!qR4';
  const operadorPassNueva = 'Z7@nT3$wB5!kM9#xQ2';

  let adminId: string;
  let adminEmail: string;
  const adminPassword = 'X8#rL4$pV6!nK2@mQ9';

  const correosEncolados: CorreoAEnviar[] = [];
  let espiaCola: jest.SpyInstance;

  function ip(): string {
    contadorIp += 1;
    return `198.19.52.${(contadorIp % 250) + 1}`;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    app.set('trust proxy', 1);
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
    await app.init();

    prisma = app.get(PrismaService);
    const cola = app.get<ColaNotificacionesPort>(COLA_NOTIFICACIONES_PORT);
    espiaCola = jest.spyOn(cola, 'encolar').mockImplementation(async (correo: CorreoAEnviar) => {
      correosEncolados.push(correo);
    });

    const sufijo = randomUUID().slice(0, 8);
    operadorEmail = `recup.operador.${sufijo}@example.com`;
    const operador = await prisma.usuario.create({
      data: {
        email: operadorEmail,
        passwordHash: await hash(operadorPassInicial),
        nombre: 'Operador Recuperación',
        rol: 'OPERADOR',
        politicaVersion: '1.0',
        politicaAceptadaEn: new Date(),
      },
    });
    operadorId = operador.id;

    adminEmail = `totp.admin.${sufijo}@example.com`;
    const admin = await prisma.usuario.create({
      data: {
        email: adminEmail,
        passwordHash: await hash(adminPassword),
        nombre: 'Admin Totp',
        rol: 'ADMIN',
        politicaVersion: '1.0',
        politicaAceptadaEn: new Date(),
      },
    });
    adminId = admin.id;
  });

  afterAll(async () => {
    espiaCola?.mockRestore();
    const ids = [operadorId, adminId].filter(Boolean);
    if (ids.length > 0) {
      await prisma.tokenRecuperacion.deleteMany({ where: { usuarioId: { in: ids } } });
      // BitacoraAuditoria es de solo inserción (RN-17); desactivamos las cuentas de prueba.
      await prisma.usuario.updateMany({ where: { id: { in: ids } }, data: { activo: false } });
    }
    await app?.close();
  });

  it('1. recuperación de contraseña: 202 neutro, contraseña débil → 422, restablecer cierra sesiones y token es de un solo uso', async () => {
    // Abrir una sesión previa para comprobar que restablecer la cierra.
    const loginPrevio = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: operadorEmail, password: operadorPassInicial })
      .expect(200);
    const cookiePrevia = loginPrevio.headers['set-cookie'];

    const resExistente = await request(app.getHttpServer())
      .post('/api/v1/auth/recuperar')
      .set('X-Forwarded-For', ip())
      .send({ email: operadorEmail })
      .expect(202);

    const resInexistente = await request(app.getHttpServer())
      .post('/api/v1/auth/recuperar')
      .set('X-Forwarded-For', ip())
      .send({ email: `no-existe-${randomUUID().slice(0, 6)}@example.com` })
      .expect(202);

    expect(resExistente.body).toEqual(resInexistente.body);
    expect(resExistente.body.mensaje).toContain('Si el correo está registrado');

    const correoRecup = correosEncolados.find(
      (c) => c.plantilla === 'recuperar-contrasena' && c.para === operadorEmail,
    );
    expect(correoRecup).toBeDefined();
    const tokenPlano = (
      correoRecup as Extract<CorreoAEnviar, { plantilla: 'recuperar-contrasena' }>
    ).datos.token;
    expect(tokenPlano.length).toBeGreaterThan(20);

    // En BD solo existe el hash SHA-256, nunca el token en claro.
    const registroToken = await prisma.tokenRecuperacion.findFirstOrThrow({
      where: { usuarioId: operadorId },
      orderBy: { creadoEn: 'desc' },
    });
    expect(registroToken.tokenHash).not.toBe(tokenPlano);
    expect(registroToken.usadoEn).toBeNull();

    // Contraseña débil en español (zxcvbn-ts) → 422 sin consumir el token.
    const debil = await request(app.getHttpServer())
      .post('/api/v1/auth/restablecer')
      .set('X-Forwarded-For', ip())
      .send({ token: tokenPlano, nuevaContrasena: 'Contrasena1234' })
      .expect(422);
    expect(debil.body).toMatchObject({
      code: 'REGLA_NEGOCIO',
      details: { motivo: 'CONTRASENA_DEBIL', campo: 'nuevaContrasena' },
    });

    const tokenAunVigente = await prisma.tokenRecuperacion.findUniqueOrThrow({
      where: { id: registroToken.id },
    });
    expect(tokenAunVigente.usadoEn).toBeNull();

    // Restablecimiento con contraseña fuerte → 200.
    await request(app.getHttpServer())
      .post('/api/v1/auth/restablecer')
      .set('X-Forwarded-For', ip())
      .send({ token: tokenPlano, nuevaContrasena: operadorPassNueva })
      .expect(200);

    // Sesiones previas cerradas: el refresh con la cookie anterior falla con 401.
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', ip())
      .set('Cookie', cookiePrevia)
      .expect(401);

    // Reutilizar el mismo token → 400.
    await request(app.getHttpServer())
      .post('/api/v1/auth/restablecer')
      .set('X-Forwarded-For', ip())
      .send({ token: tokenPlano, nuevaContrasena: 'Otro#Fuerte9$Segura2!' })
      .expect(400);

    // Login con la nueva contraseña funciona.
    const loginNuevo = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: operadorEmail, password: operadorPassNueva })
      .expect(200);
    expect(loginNuevo.body.accessToken).toEqual(expect.any(String));
  });

  it('2. flujo TOTP completo de ADMIN: iniciar, confirmar, login con TOTP y código de recuperación, y desactivar', async () => {
    const otplib = cargarOtplib();

    const loginInicial = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);
    const tokenAdmin = loginInicial.body.accessToken as string;

    // 1. Iniciar configuración TOTP.
    const inicio = await request(app.getHttpServer())
      .post('/api/v1/auth/totp/iniciar')
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    const secreto = inicio.body.secreto as string;
    expect(secreto.length).toBeGreaterThan(10);
    expect(inicio.body.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);

    // 2. Confirmar con código real generado por otplib.
    const codigoConfirmacion = otplib.generateSync({ secret: secreto });
    const confirmacion = await request(app.getHttpServer())
      .post('/api/v1/auth/totp/confirmar')
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ codigo: codigoConfirmacion })
      .expect(200);
    const codigosRecuperacion = confirmacion.body.codigosRecuperacion as string[];
    expect(codigosRecuperacion).toHaveLength(8);
    expect(codigosRecuperacion[0]).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // 3. Login devuelve requiereTotp: true sin accessToken.
    const loginConTotp = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);
    expect(loginConTotp.body).toEqual({
      requiereTotp: true,
      desafioTotp: expect.any(String),
    });

    // 4. Completar login con código TOTP válido.
    const codigoLogin = otplib.generateSync({ secret: secreto });
    const verificadoTotp = await request(app.getHttpServer())
      .post('/api/v1/auth/totp/verificar-login')
      .set('X-Forwarded-For', ip())
      .send({ desafioTotp: loginConTotp.body.desafioTotp, codigo: codigoLogin })
      .expect(200);
    expect(verificadoTotp.body.accessToken).toEqual(expect.any(String));
    expect(verificadoTotp.body.usuario.totpActivo).toBe(true);

    // 5. Completar login con código de recuperación de un solo uso.
    const loginRecup = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);
    const codigoUnUso = codigosRecuperacion[0];
    const verificadoRecup = await request(app.getHttpServer())
      .post('/api/v1/auth/totp/verificar-login')
      .set('X-Forwarded-For', ip())
      .send({ desafioTotp: loginRecup.body.desafioTotp, codigo: codigoUnUso })
      .expect(200);
    const tokenAdminConTotp = verificadoRecup.body.accessToken as string;

    // 6. Reutilizar el código de recuperación ya consumido → 401.
    const loginReuso = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/auth/totp/verificar-login')
      .set('X-Forwarded-For', ip())
      .send({ desafioTotp: loginReuso.body.desafioTotp, codigo: codigoUnUso })
      .expect(401);

    // 7. Desactivar TOTP y comprobar que el login vuelve a ser directo.
    const codigoDesactivar = otplib.generateSync({ secret: secreto });
    const desactivado = await request(app.getHttpServer())
      .post('/api/v1/auth/totp/desactivar')
      .set('X-Forwarded-For', ip())
      .set('Authorization', `Bearer ${tokenAdminConTotp}`)
      .send({ contrasenaActual: adminPassword, codigo: codigoDesactivar })
      .expect(200);
    expect(desactivado.body).toEqual({ totpActivo: false });

    const loginSinTotp = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip())
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);
    expect(loginSinTotp.body.accessToken).toEqual(expect.any(String));
    expect(loginSinTotp.body.usuario.totpActivo).toBe(false);
  });
});
