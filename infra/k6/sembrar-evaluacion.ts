// Siembra determinista para evaluación de eficiencia de desempeño (HT-10, D19).
// Inserta 5 000 clientes (RN-11), 8 000 pólizas (POL-AAAA-NNNNN), 8 000 cuotas,
// 40 000 pagos validados, 40 000 aplicaciones y 40 000 recibos anclados sintéticos,
// actualiza `secuencia_poliza` y verifica que la cola `anclaje-recibos` en Redis está vacía.
//
// Uso:
//   pnpm --filter @oasis/api exec tsx ../../infra/k6/sembrar-evaluacion.ts

import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as cargarEnv } from 'dotenv';
import Redis from 'ioredis';
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../apps/api/src/generated/prisma/client';

const DIRECTORIO_ACTUAL = dirname(fileURLToPath(import.meta.url));
const RAIZ_REPO = resolve(DIRECTORIO_ACTUAL, '../..');

cargarEnv({
  path: [resolve(RAIZ_REPO, 'apps/api/.env'), resolve(RAIZ_REPO, '.env')],
  quiet: true,
});

const SEMILLA = 'oasis-evaluacion-ht10-s7';
const TOTAL_CLIENTES = 5_000;
const TOTAL_POLIZAS = 8_000;
const PAGOS_POR_POLIZA = 5;
const TOTAL_PAGOS = TOTAL_POLIZAS * PAGOS_POR_POLIZA;
const OFFSET_POLIZA = 10_000;
const TAMANO_LOTE = 1_000;

const PROVINCIAS = ['17', '09', '01', '18', '06', '10', '11', '07', '13', '02'] as const;
const NOMBRES = [
  'Carlos',
  'María',
  'José',
  'Ana',
  'Luis',
  'Carmen',
  'Jorge',
  'Lucía',
  'Diego',
  'Sofía',
] as const;
const APELLIDOS = [
  'Andrade',
  'Benítez',
  'Cabrera',
  'Dávila',
  'Espinoza',
  'Flores',
  'Guevara',
  'Herrera',
  'Jaramillo',
  'Loor',
] as const;

function enIndice<T>(lista: readonly T[], indice: number): T {
  const elemento = lista[indice % lista.length];
  if (elemento === undefined) {
    throw new Error(`Lista vacía al resolver índice ${indice}`);
  }
  return elemento;
}

function sha256Hex(entrada: string): string {
  return createHash('sha256').update(`${SEMILLA}:${entrada}`).digest('hex');
}

function uuidDeterminista(entidad: string, indice: number): string {
  const bytes = createHash('sha256').update(`${SEMILLA}:${entidad}:${indice}`).digest();
  // Marca versión 4 y variante RFC 4122 para producir un UUID estándar reproducible.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function digitoVerificadorCedula(base9: string): number {
  let suma = 0;
  for (let i = 0; i < 9; i += 1) {
    const producto = Number(base9[i]) * (i % 2 === 0 ? 2 : 1);
    suma += producto > 9 ? producto - 9 : producto;
  }
  return (10 - (suma % 10)) % 10;
}

function generarCedulaValida(indice: number): string {
  const provincia = PROVINCIAS[indice % PROVINCIAS.length] ?? '17';
  const tercerDigito = Math.floor(indice / 1_000) % 6;
  const secuencial = String(100_000 + indice).slice(-6);
  const base9 = `${provincia}${tercerDigito}${secuencial}`;
  const cedula = `${base9}${digitoVerificadorCedula(base9)}`;
  if (!/^(0[1-9]|1\d|2[0-4]|30)[0-5]\d{7}$/.test(cedula)) {
    throw new Error(`Cédula generada inválida para índice ${indice}: ${cedula}`);
  }
  return cedula;
}

function normalizarBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function fechaGuayaquilHoy(): string {
  return new Date(Date.now() - 5 * 3_600 * 1_000).toISOString().slice(0, 10);
}

function sumarDias(fechaIso: string, dias: number): Date {
  const base = new Date(`${fechaIso}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + dias);
  return base;
}

async function insertarEnLotes<T>(
  elementos: readonly T[],
  tamanoLote: number,
  insertar: (lote: T[]) => Promise<unknown>,
): Promise<void> {
  for (let inicio = 0; inicio < elementos.length; inicio += tamanoLote) {
    const lote = elementos.slice(inicio, inicio + tamanoLote);
    await insertar(lote);
  }
}

async function verificarColaAnclajeVacia(): Promise<void> {
  const host = process.env.REDIS_HOST?.trim() || 'localhost';
  const port = Number(process.env.REDIS_PORT ?? '6379');
  const password = process.env.REDIS_PASSWORD?.trim() || undefined;
  const redis = new Redis({ host, port, password, maxRetriesPerRequest: 2 });

  try {
    const [esperando, activos, retrasados, priorizados] = await Promise.all([
      redis.llen('bull:anclaje-recibos:wait'),
      redis.llen('bull:anclaje-recibos:active'),
      redis.zcard('bull:anclaje-recibos:delayed'),
      redis.zcard('bull:anclaje-recibos:prioritized'),
    ]);
    const total = esperando + activos + retrasados + priorizados;
    if (total > 0) {
      throw new Error(
        `La cola anclaje-recibos en Redis no está vacía (wait=${esperando}, active=${activos}, delayed=${retrasados}, prioritized=${priorizados}). Espere a que drene antes de medir.`,
      );
    }
    console.log('Cola anclaje-recibos verificada: 0 trabajos pendientes.');
  } finally {
    await redis.quit();
  }
}

async function main(): Promise<void> {
  const inicioMs = Date.now();
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('Falta DATABASE_URL para ejecutar la siembra de evaluación.');
  }

  const chainId = Number(process.env.CHAIN_ID ?? '31337');
  const contratoEnv = process.env.CONTRACT_ADDRESS?.trim() ?? '';
  const contractAddress = /^0x[0-9a-fA-F]{40}$/.test(contratoEnv)
    ? contratoEnv.toLowerCase()
    : '0x0000000000000000000000000000000000000001';

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    const [aseguradoras, ramos, metodosPago, operador] = await Promise.all([
      prisma.aseguradora.findMany({
        where: { activo: true },
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
      prisma.ramo.findMany({
        where: { activo: true },
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
      prisma.metodoPago.findMany({
        where: { activo: true },
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
      prisma.usuario.findFirst({
        where: { rol: 'OPERADOR', activo: true },
        select: { id: true, passwordHash: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    if (!aseguradoras.length || !ramos.length || !metodosPago.length || !operador) {
      throw new Error(
        'Faltan catálogos base (aseguradoras, ramos, métodos de pago o usuario personal). Ejecute el seed antes de sembrar evaluación.',
      );
    }

    const hoyIso = fechaGuayaquilHoy();
    const anioActual = Number(hoyIso.slice(0, 4));
    const fechaInicioPoliza = sumarDias(hoyIso, -60);
    const fechaFinPoliza = sumarDias(hoyIso, 305);
    const fechaValidacion = new Date(`${hoyIso}T12:00:00.000Z`);

    // 20 operadores sintéticos para simular hasta 20 usuarios concurrentes en E2
    // respetando el límite por usuario de OP6 (30 verificaciones/min por cuenta).
    const operadoresEval = Array.from({ length: 20 }, (_, i) => ({
      id: uuidDeterminista('operador-eval', i),
      email: `eval.op${String(i + 1).padStart(2, '0')}@oasisseguros.ec`,
      passwordHash: operador.passwordHash,
      nombre: `Operador Evaluación ${i + 1}`,
      rol: 'OPERADOR' as const,
      activo: true,
    }));
    await prisma.usuario.createMany({ data: operadoresEval, skipDuplicates: true });

    console.log(`Sembrando ${TOTAL_CLIENTES} clientes (RN-11)...`);
    const clientes = Array.from({ length: TOTAL_CLIENTES }, (_, i) => {
      const id = uuidDeterminista('cliente', i);
      const identificacion = generarCedulaValida(i);
      const nombres = `${NOMBRES[i % NOMBRES.length]} Eval${i + 1}`;
      const apellidos = `${APELLIDOS[Math.floor(i / 10) % APELLIDOS.length]} ${APELLIDOS[Math.floor(i / 100) % APELLIDOS.length]}`;
      const email = `eval.cliente.${i + 1}@oasis.invalid`;
      return {
        id,
        tipoPersona: 'NATURAL' as const,
        tipoIdentificacion: 'CEDULA' as const,
        identificacion,
        nombres,
        apellidos,
        email,
        telefono: `+59398${String(1_000_000 + i).slice(-7)}`,
        busqueda: normalizarBusqueda(`${nombres} ${apellidos} ${identificacion} ${email}`),
        activo: true,
      };
    });

    await insertarEnLotes(clientes, TAMANO_LOTE, (lote) =>
      prisma.cliente.createMany({ data: lote, skipDuplicates: true }),
    );

    console.log(`Sembrando ${TOTAL_POLIZAS} pólizas (POL-${anioActual}-NNNNN) y sus cuotas...`);
    const polizas = Array.from({ length: TOTAL_POLIZAS }, (_, i) => {
      const numeroSecuencial = OFFSET_POLIZA + i + 1;
      return {
        id: uuidDeterminista('poliza', i),
        numero: `POL-${anioActual}-${String(numeroSecuencial).padStart(5, '0')}`,
        clienteId: enIndice(clientes, i).id,
        aseguradoraId: enIndice(aseguradoras, i).id,
        ramoId: enIndice(ramos, i).id,
        primaTotal: '2000.00',
        fechaInicio: fechaInicioPoliza,
        fechaFin: fechaFinPoliza,
        estado: 'VIGENTE' as const,
      };
    });

    await insertarEnLotes(polizas, TAMANO_LOTE, (lote) =>
      prisma.poliza.createMany({ data: lote, skipDuplicates: true }),
    );

    const cuotas = polizas.map((poliza, i) => ({
      id: uuidDeterminista('cuota', i),
      polizaId: poliza.id,
      numero: 1,
      valor: '2000.00',
      valorPagado: '500.00',
      fechaVencimiento: fechaFinPoliza,
      estado: 'PARCIAL' as const,
    }));

    await insertarEnLotes(cuotas, TAMANO_LOTE, (lote) =>
      prisma.cuota.createMany({ data: lote, skipDuplicates: true }),
    );

    const ultimoNumero = OFFSET_POLIZA + TOTAL_POLIZAS;
    await prisma.$executeRaw`
      INSERT INTO "secuencia_poliza" ("anio", "ultimo_numero")
      VALUES (${anioActual}, ${ultimoNumero})
      ON CONFLICT ("anio")
      DO UPDATE SET "ultimo_numero" = GREATEST("secuencia_poliza"."ultimo_numero", EXCLUDED."ultimo_numero")
    `;

    console.log(`Sembrando ${TOTAL_PAGOS} pagos validados, aplicaciones y recibos anclados...`);
    for (
      let inicioPoliza = 0;
      inicioPoliza < TOTAL_POLIZAS;
      inicioPoliza += TAMANO_LOTE / PAGOS_POR_POLIZA
    ) {
      const finPoliza = Math.min(inicioPoliza + TAMANO_LOTE / PAGOS_POR_POLIZA, TOTAL_POLIZAS);
      const lotePagos = [];
      const loteAplicaciones = [];
      const loteRecibos = [];

      for (let pi = inicioPoliza; pi < finPoliza; pi += 1) {
        const poliza = enIndice(polizas, pi);
        const cuota = enIndice(cuotas, pi);
        for (let k = 0; k < PAGOS_POR_POLIZA; k += 1) {
          const indicePago = pi * PAGOS_POR_POLIZA + k;
          const pagoId = uuidDeterminista('pago', indicePago);
          const reciboId = uuidDeterminista('recibo', indicePago);
          const metodoPagoId = enIndice(metodosPago, indicePago).id;
          const fechaPago = sumarDias(hoyIso, -55 + k);
          const codigoRecibo = `RC-${sha256Hex(`recibo-codigo:${indicePago}`).slice(0, 12).toUpperCase()}`;

          lotePagos.push({
            id: pagoId,
            polizaId: poliza.id,
            monto: '100.00',
            fechaPago,
            metodoPagoId,
            referencia: `EVAL-REF-${pi + 1}-${k + 1}`,
            estado: 'VALIDADO' as const,
            registradoPorId: operador.id,
            validadoPorId: operador.id,
            validadoEn: fechaValidacion,
          });

          loteAplicaciones.push({
            pagoId,
            cuotaId: cuota.id,
            polizaId: poliza.id,
            monto: '100.00',
          });

          loteRecibos.push({
            id: reciboId,
            codigo: codigoRecibo,
            pagoId,
            idOnchain: `0x${sha256Hex(`id-onchain:${indicePago}`)}`,
            hashRecibo: `0x${sha256Hex(`hash-recibo:${indicePago}`)}`,
            sal: `0x${sha256Hex(`sal:${indicePago}`)}`,
            payloadCanonico: JSON.stringify({
              codigo: codigoRecibo,
              monto: '100.00',
              poliza: poliza.numero,
              version: 1,
            }),
            estado: 'ANCLADO' as const,
            txHash: `0x${sha256Hex(`tx-hash:${indicePago}`)}`,
            blockNumber: BigInt(1_000_000 + indicePago),
            gasUsed: BigInt(85_000),
            effectiveGasPrice: BigInt(30_000_000_000),
            chainId,
            contractAddress,
            intentos: 1,
            enviadoEn: fechaValidacion,
            ancladoEn: fechaValidacion,
          });
        }
      }

      await prisma.pago.createMany({ data: lotePagos, skipDuplicates: true });
      await prisma.aplicacionPago.createMany({ data: loteAplicaciones, skipDuplicates: true });
      await prisma.recibo.createMany({ data: loteRecibos, skipDuplicates: true });
    }

    await verificarColaAnclajeVacia();

    const segundos = ((Date.now() - inicioMs) / 1000).toFixed(2);
    console.log(
      `Siembra completada en ${segundos} s: ${TOTAL_CLIENTES} clientes, ${TOTAL_POLIZAS} pólizas (secuencia ${anioActual}=${ultimoNumero}), ${TOTAL_PAGOS} pagos y recibos.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Error en sembrar-evaluacion:', error instanceof Error ? error.message : error);
  process.exit(1);
});
