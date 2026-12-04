import {
  configuracionCorreoDelEntorno,
  umbralSaldoOperadoraDelEntorno,
  validateEnv,
  validateWorkerEnv,
} from './env.schema';

const CLAVE_PRIVADA = `0x${'a'.repeat(64)}`;

const ENTORNO_VALIDO = {
  DATABASE_URL: 'postgresql://oasis:oasis@localhost:5432/oasis?schema=public',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('Validación del entorno con Zod', () => {
  it('acepta un entorno válido y aplica los valores por defecto', () => {
    const entorno = validateEnv(ENTORNO_VALIDO);

    expect(entorno.NODE_ENV).toBe('development');
    expect(entorno.PORT).toBe(3000);
    expect(entorno.LOG_LEVEL).toBe('info');
    expect(entorno.LOG_PRETTY).toBe(false);
    expect(entorno.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(entorno.REDIS_HOST).toBe('localhost');
  });

  it('rechaza un entorno con variables faltantes y las lista todas juntas', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
    try {
      validateEnv({});
      fail('debió lanzar un error');
    } catch (error) {
      const mensaje = (error as Error).message;
      // No se detiene en la primera: informa todas las variables con problema.
      expect(mensaje).toMatch(/DATABASE_URL/);
      expect(mensaje).toMatch(/JWT_ACCESS_SECRET/);
      expect(mensaje).toMatch(/JWT_REFRESH_SECRET/);
    }
  });

  it('rechaza variables inválidas con un mensaje por variable', () => {
    expect(() =>
      validateEnv({
        ...ENTORNO_VALIDO,
        PORT: 'no-es-un-puerto',
        NODE_ENV: 'staging',
        LOG_LEVEL: 'verboso',
        LOG_PRETTY: 'si',
      }),
    ).toThrow(/PORT/);

    try {
      validateEnv({
        ...ENTORNO_VALIDO,
        PORT: 'no-es-un-puerto',
        NODE_ENV: 'staging',
        LOG_LEVEL: 'verboso',
      });
      fail('debió lanzar un error');
    } catch (error) {
      const mensaje = (error as Error).message;
      expect(mensaje).toMatch(/PORT/);
      expect(mensaje).toMatch(/NODE_ENV/);
      expect(mensaje).toMatch(/LOG_LEVEL/);
    }
  });

  it('exige la clave operadora solo en el entorno del worker', () => {
    // El API no conoce OPERATOR_PRIVATE_KEY (ADR-006): su esquema la ignora.
    expect(validateEnv(ENTORNO_VALIDO)).not.toHaveProperty('OPERATOR_PRIVATE_KEY');

    // El worker la exige y valida su formato.
    expect(() => validateWorkerEnv(ENTORNO_VALIDO)).toThrow(/OPERATOR_PRIVATE_KEY/);

    expect(() => validateWorkerEnv({ ...ENTORNO_VALIDO, OPERATOR_PRIVATE_KEY: '0x1234' })).toThrow(
      /OPERATOR_PRIVATE_KEY/,
    );

    expect(
      validateWorkerEnv({ ...ENTORNO_VALIDO, OPERATOR_PRIVATE_KEY: CLAVE_PRIVADA })
        .OPERATOR_PRIVATE_KEY,
    ).toBe(CLAVE_PRIVADA);
  });

  it('el umbral del saldo de la operadora es del worker, configurable y por defecto 0.5 (HU-42)', () => {
    const worker = { ...ENTORNO_VALIDO, OPERATOR_PRIVATE_KEY: CLAVE_PRIVADA };
    expect(validateEnv(ENTORNO_VALIDO)).not.toHaveProperty('UMBRAL_SALDO_OPERADORA_POL');
    expect(validateWorkerEnv(worker).UMBRAL_SALDO_OPERADORA_POL).toBe('0.5');
    expect(
      validateWorkerEnv({ ...worker, UMBRAL_SALDO_OPERADORA_POL: '2.25' })
        .UMBRAL_SALDO_OPERADORA_POL,
    ).toBe('2.25');
    expect(() => validateWorkerEnv({ ...worker, UMBRAL_SALDO_OPERADORA_POL: '0' })).toThrow(
      /UMBRAL_SALDO_OPERADORA_POL/,
    );
    expect(() => validateWorkerEnv({ ...worker, UMBRAL_SALDO_OPERADORA_POL: 'mucho' })).toThrow(
      /UMBRAL_SALDO_OPERADORA_POL/,
    );
  });

  it('lee el umbral del entorno del proceso con el mismo esquema', () => {
    expect(umbralSaldoOperadoraDelEntorno({})).toBe('0.5');
    expect(umbralSaldoOperadoraDelEntorno({ UMBRAL_SALDO_OPERADORA_POL: '1000' })).toBe('1000');
    expect(() => umbralSaldoOperadoraDelEntorno({ UMBRAL_SALDO_OPERADORA_POL: '-1' })).toThrow(
      /UMBRAL_SALDO_OPERADORA_POL/,
    );
  });
});

describe('configuracionCorreoDelEntorno', () => {
  const PRODUCCION = {
    NODE_ENV: 'production',
    SMTP_HOST: 'smtp.brevo.com',
    SMTP_PORT: '587',
    APP_PUBLIC_URL: 'https://oasis.example.com',
  };

  it('en desarrollo usa Mailpit y localhost por defecto', () => {
    const config = configuracionCorreoDelEntorno({});
    expect(config).toMatchObject({
      host: 'localhost',
      port: 1025,
      appPublicUrl: 'http://localhost:5173',
    });
  });

  it('en producción acepta el correo completo', () => {
    expect(configuracionCorreoDelEntorno(PRODUCCION)).toMatchObject({
      host: 'smtp.brevo.com',
      port: 587,
      appPublicUrl: 'https://oasis.example.com',
    });
  });

  it.each(['SMTP_HOST', 'SMTP_PORT', 'APP_PUBLIC_URL'])(
    'en producción exige %s y no usa el valor de desarrollo',
    (variable) => {
      const entorno: Record<string, unknown> = { ...PRODUCCION };
      delete entorno[variable];
      expect(() => configuracionCorreoDelEntorno(entorno)).toThrow(new RegExp(variable));
    },
  );

  it.each(['http://localhost:5173', 'http://127.0.0.1:5173'])(
    'en producción rechaza APP_PUBLIC_URL local (%s)',
    (url) => {
      expect(() => configuracionCorreoDelEntorno({ ...PRODUCCION, APP_PUBLIC_URL: url })).toThrow(
        /APP_PUBLIC_URL/,
      );
    },
  );
});
