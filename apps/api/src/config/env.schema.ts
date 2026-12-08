import { z } from 'zod';

const urlOpcional = z.preprocess(
  (valor) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor),
  z.url('Debe ser una URL válida').optional(),
);

const direccionOpcional = z.preprocess(
  (valor) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor),
  z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/, 'Debe ser una dirección Ethereum (0x + 40 hex)')
    .optional(),
);

/** Trata la cadena vacía como ausente (las variables opcionales de `.env` llegan así). */
const textoOpcional = z.preprocess(
  (valor) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor),
  z.string().optional(),
);

/** Acepta solo "true"/"false" (evita el `z.coerce.boolean()` que convierte "false" en true). */
const booleano = z
  .enum(['true', 'false'])
  .default('false')
  .transform((valor) => valor === 'true');

/**
 * Esquema del API: NO incluye OPERATOR_PRIVATE_KEY, que solo existe en el
 * proceso worker (ADR-006).
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // Logs: JSON siempre; la salida legible es una opción explícita de desarrollo.
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  LOG_PRETTY: booleano,

  // Identidad y puerto del exporter de métricas (lo usa sobre todo el worker).
  METRICS_APP: z.string().min(1).default('oasis-api'),
  WORKER_METRICS_PORT: z.coerce.number().int().min(1).max(65535).default(9101),

  // Orígenes permitidos para el SPA en desarrollo (lista separada por comas).
  // En producción Caddy sirve SPA y API en el mismo origen (ADR-009).
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),

  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_PASSWORD: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET debe tener al menos 32 caracteres'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET debe tener al menos 32 caracteres'),
  JWT_ACCESS_TTL: z.string().min(2).default('15m'),
  JWT_REFRESH_TTL: z.string().min(2).default('7d'),

  CHAIN_ID: z.coerce.number().int().positive().default(31337),
  RPC_URL: z.url('RPC_URL inválida').default('http://127.0.0.1:8545'),
  RPC_URL_FALLBACK: urlOpcional,
  CONTRACT_ADDRESS: direccionOpcional,
  MAX_FEE_PER_GAS_GWEI: z.coerce.number().positive().default(50),
  EXPLORER_BASE_URL: z.url('EXPLORER_BASE_URL inválida').default('https://amoy.polygonscan.com'),

  DOMAIN: z.string().min(1).default('localhost'),
  ARCHIVOS_DIR: z.string().min(1).default('./storage/archivos'),

  /**
   * Límites del rate limiter por IP/min. Configurables porque los valores por
   * defecto son de seguridad (5/min en login) y una prueba de carga mediría el
   * limitador; ver docs/despliegue.md.
   */
  THROTTLE_GLOBAL_LIMIT: z.coerce.number().int().positive().default(100),
  THROTTLE_LOGIN_LIMIT: z.coerce.number().int().positive().default(5),
  THROTTLE_REFRESH_LIMIT: z.coerce.number().int().positive().default(20),
});

export type Env = z.infer<typeof envSchema>;

/**
 * HT-12 (D14, ADR-023): variables del correo, solo del proceso worker. En desarrollo apuntan a
 * Mailpit (T6) y en producción a Brevo (HT-06); el API nunca las lee.
 */
const correoSchema = z.object({
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: booleano,
  SMTP_USER: textoOpcional,
  SMTP_PASS: textoOpcional,
  SMTP_FROM: z.string().min(3).default('Oasis Seguros <no-responder@oasis.local>'),
  /** URL pública del sistema: enlaces de los correos y del QR del recibo. */
  APP_PUBLIC_URL: z.url('APP_PUBLIC_URL inválida').default('http://localhost:5173'),
});

/** Entorno del worker: agrega la clave de firma custodial, el umbral de su saldo y el correo. */
export const workerEnvSchema = envSchema.extend({
  ...correoSchema.shape,
  OPERATOR_PRIVATE_KEY: z
    .string()
    .regex(/^0x[0-9a-fA-F]{64}$/, 'OPERATOR_PRIVATE_KEY debe ser una clave privada de 32 bytes'),
  /** HU-42 (D17): bajo este saldo en POL, el worker alerta en logs y en el panel del ADMIN. */
  UMBRAL_SALDO_OPERADORA_POL: z
    .string()
    .regex(/^\d+(\.\d{1,18})?$/, 'Se espera un decimal en POL')
    .refine((valor) => Number(valor) > 0, 'Debe ser mayor que cero')
    .default('0.5'),
});

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

function formatearErrores(error: z.ZodError): string {
  const lineas = error.issues.map(
    (issue) => `  - ${issue.path.join('.') || '(raíz)'}: ${issue.message}`,
  );
  return lineas.join('\n');
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const resultado = envSchema.safeParse(raw);
  if (!resultado.success) {
    throw new Error(`Configuración de entorno inválida:\n${formatearErrores(resultado.error)}`);
  }
  return resultado.data;
}

export function validateWorkerEnv(raw: Record<string, unknown>): WorkerEnv {
  const resultado = workerEnvSchema.safeParse(raw);
  if (!resultado.success) {
    throw new Error(
      `Configuración de entorno del worker inválida:\n${formatearErrores(resultado.error)}`,
    );
  }
  return resultado.data;
}

/**
 * Lee y valida la clave de la cuenta operadora (ADR-006); solo la invoca el
 * proceso worker.
 */
export function claveOperadoraDelEntorno(
  raw: Record<string, unknown> = process.env,
): `0x${string}` {
  const parseo = workerEnvSchema.shape.OPERATOR_PRIVATE_KEY.safeParse(raw.OPERATOR_PRIVATE_KEY);
  if (!parseo.success) {
    throw new Error(
      'OPERATOR_PRIVATE_KEY ausente o inválida. Solo el proceso worker debe configurarla.',
    );
  }
  return parseo.data as `0x${string}`;
}

/** Configuración SMTP ya validada, tal como la consume el adaptador de Nodemailer. */
export interface ConfiguracionCorreo {
  host: string;
  port: number;
  secure: boolean;
  usuario?: string;
  contrasena?: string;
  remitente: string;
  appPublicUrl: string;
}

/** Los valores de desarrollo (Mailpit, localhost) no pueden llegar a producción por omisión. */
function exigirCorreoDeProduccion(raw: Record<string, unknown>, appPublicUrl: string): void {
  const problemas = ['SMTP_HOST', 'SMTP_PORT', 'APP_PUBLIC_URL']
    .filter((variable) => raw[variable] === undefined || raw[variable] === '')
    .map((variable) => `  - ${variable}: obligatoria en producción`);
  if (
    problemas.length === 0 &&
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(appPublicUrl).hostname)
  ) {
    problemas.push('  - APP_PUBLIC_URL: no puede apuntar a localhost en producción');
  }
  if (problemas.length > 0) {
    throw new Error(`Configuración de correo inválida:\n${problemas.join('\n')}`);
  }
}

/** Lee la configuración del correo (HT-12); solo la invoca el proceso worker. */
export function configuracionCorreoDelEntorno(
  raw: Record<string, unknown> = process.env,
): ConfiguracionCorreo {
  const parseo = correoSchema.safeParse(raw);
  if (!parseo.success) {
    throw new Error(`Configuración de correo inválida:\n${formatearErrores(parseo.error)}`);
  }
  if (raw.NODE_ENV === 'production') {
    exigirCorreoDeProduccion(raw, parseo.data.APP_PUBLIC_URL);
  }
  return {
    host: parseo.data.SMTP_HOST,
    port: parseo.data.SMTP_PORT,
    secure: parseo.data.SMTP_SECURE,
    usuario: parseo.data.SMTP_USER,
    contrasena: parseo.data.SMTP_PASS,
    remitente: parseo.data.SMTP_FROM,
    appPublicUrl: parseo.data.APP_PUBLIC_URL,
  };
}

/** Lee y valida el umbral del saldo de la operadora (HU-42); solo lo invoca el worker. */
export function umbralSaldoOperadoraDelEntorno(raw: Record<string, unknown> = process.env): string {
  const parseo = workerEnvSchema.shape.UMBRAL_SALDO_OPERADORA_POL.safeParse(
    raw.UMBRAL_SALDO_OPERADORA_POL,
  );
  if (!parseo.success) {
    throw new Error(
      `UMBRAL_SALDO_OPERADORA_POL inválido: ${parseo.error.issues.map((i) => i.message).join('; ')}`,
    );
  }
  return parseo.data;
}
