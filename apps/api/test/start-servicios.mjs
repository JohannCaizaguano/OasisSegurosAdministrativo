// Lanzador de la infraestructura para Playwright (y para pruebas locales):
//   1. Nodo Hardhat local y despliegue (pnpm dev:chain), salvo que :8545 ya responda.
//   2. API y worker de NestJS.
// Playwright espera el health del API y, al terminar, apaga el árbol completo.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PrismaPg } from '@prisma/adapter-pg';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

import { PrismaClient } from '../dist/generated/prisma/client.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const raizRepo = resolve(aqui, '../../..');
const rutaApi = resolve(raizRepo, 'apps/api');

const hijos = [];
let apagando = false;

/** PIDs de toda la descendencia de `raiz` (POSIX), leídos de `ps`. */
function descendientes(raiz) {
  const salida = spawnSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' }).stdout ?? '';
  const hijosDe = new Map();
  for (const linea of salida.split('\n')) {
    const [pid, ppid] = linea.trim().split(/\s+/).map(Number);
    if (!pid) continue;
    hijosDe.set(ppid, [...(hijosDe.get(ppid) ?? []), pid]);
  }
  const encontrados = [];
  const pendientes = [raiz];
  while (pendientes.length > 0) {
    for (const pid of hijosDe.get(pendientes.pop()) ?? []) {
      encontrados.push(pid);
      pendientes.push(pid);
    }
  }
  return encontrados;
}

/**
 * Cierra los hijos y TODA su descendencia, sin tocar al proceso padre. `child.kill()` solo
 * señaliza al shell intermedio (`shell: true`). Los hijos no se separan del grupo para que también
 * los alcance el SIGKILL que Playwright envía al grupo del webServer.
 */
function apagar(codigoSalida = 0) {
  if (apagando) return;
  apagando = true;
  for (const hijo of hijos) {
    if (hijo.exitCode !== null || hijo.signalCode !== null) continue;
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(hijo.pid), '/T', '/F'], { stdio: 'ignore' });
      continue;
    }
    for (const pid of [...descendientes(hijo.pid), hijo.pid]) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // El proceso ya había terminado.
      }
    }
  }
  setTimeout(() => process.exit(codigoSalida), 1_000);
}

process.on('SIGTERM', () => apagar(0));
process.on('SIGINT', () => apagar(0));

function lanzar(comando, argumentos, opciones = {}) {
  const hijo = spawn(comando, argumentos, {
    cwd: opciones.cwd ?? raizRepo,
    stdio: opciones.stdio ?? 'inherit',
    shell: true,
    env: { ...process.env, ...opciones.env },
  });
  hijos.push(hijo);
  if (opciones.fatal !== false) {
    hijo.on('exit', (codigo) => {
      if (!apagando && codigo !== null && codigo !== 0) {
        apagar(codigo);
      }
    });
  }
  return hijo;
}

async function esperarRpc(url = 'http://127.0.0.1:8545', intentos = 60) {
  for (let i = 0; i < intentos; i += 1) {
    try {
      const respuesta = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'eth_chainId', params: [], id: 1 }),
      });
      if (respuesta.ok) return;
    } catch {
      // todavía no responde
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error('El nodo Hardhat no respondió a tiempo');
}

async function rpc(metodo, parametros) {
  const respuesta = await fetch('http://127.0.0.1:8545', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: metodo, params: parametros, id: 1 }),
  });
  return (await respuesta.json()).result;
}

/** Un nodo reiniciado arranca vacío: el contrato del .env debe existir antes de reutilizarlo. */
async function exigirContratoDesplegado() {
  const env = readFileSync(resolve(rutaApi, '.env'), 'utf8');
  const direccion = /^CONTRACT_ADDRESS=(\S+)/m.exec(env)?.[1];
  const codigo = direccion ? await rpc('eth_getCode', [direccion, 'latest']) : undefined;
  if (!codigo || codigo === '0x') {
    throw new Error(
      `No hay contrato en CONTRACT_ADDRESS (${direccion ?? 'sin definir'}) del nodo de :8545. ` +
        'Ejecute `pnpm dev:chain` y vuelva a intentarlo.',
    );
  }
}

async function rpcResponde() {
  try {
    await esperarRpc(undefined, 1);
    return true;
  } catch {
    return false;
  }
}

function leerEnvApi() {
  return readFileSync(resolve(rutaApi, '.env'), 'utf8');
}

function valorDeEnv(env, clave, porDefecto) {
  return (
    new RegExp(`^${clave}=(.*)$`, 'm')
      .exec(env)?.[1]
      ?.trim()
      .replace(/^["']|["']$/g, '') || porDefecto
  );
}

/**
 * El API de las pruebas encola anclajes y correos que este worker procesaría al arrancar,
 * saturando la concurrencia 1. Se limpian con el worker aún detenido.
 */
async function limpiarColas() {
  const env = leerEnvApi();
  const redis = new Redis({
    host: valorDeEnv(env, 'REDIS_HOST', '127.0.0.1'),
    port: Number(valorDeEnv(env, 'REDIS_PORT', '6379')),
    password: valorDeEnv(env, 'REDIS_PASSWORD'),
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });
  try {
    await redis.connect();
    for (const cola of ['anclaje-recibos', 'notificaciones']) {
      const claves = await redis.keys(`bull:${cola}:*`);
      if (claves.length > 0) {
        await redis.del(...claves);
      }
    }
    console.log('[e2e] Colas de anclaje y notificaciones limpias.');
  } finally {
    redis.disconnect();
  }
}

/**
 * Las corridas del API dejan recibos PENDIENTE_ANCLAJE que nadie ancla. Se encolan al arrancar
 * con prioridad baja: los jobs de la suite (prioridad normal) pasan delante y el atraso se
 * drena en segundo plano con el único worker, que evita las colisiones de nonce.
 */
async function encolarAtraso() {
  const env = leerEnvApi();
  const conexion = {
    host: valorDeEnv(env, 'REDIS_HOST', '127.0.0.1'),
    port: Number(valorDeEnv(env, 'REDIS_PORT', '6379')),
    password: valorDeEnv(env, 'REDIS_PASSWORD'),
  };
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: valorDeEnv(env, 'DATABASE_URL') }),
  });
  try {
    // Un ENVIADO de una corrida anterior puede apuntar a una tx de un nodo ya reiniciado:
    // sin limpiar el txHash, el barrido lo reencola y espera 120 s un recibo inexistente.
    const huerfanos = await prisma.recibo.updateMany({
      where: { estado: 'ENVIADO', enviadoEn: { lt: new Date(Date.now() - 60_000) } },
      data: {
        estado: 'PENDIENTE_ANCLAJE',
        txHash: null,
        enviadoEn: null,
        intentos: 0,
        ultimoError: null,
      },
    });
    if (huerfanos.count > 0) {
      console.log(`[e2e] ${huerfanos.count} anclajes ENVIADO huérfanos vueltos a PENDIENTE.`);
    }
    const pendientes = await prisma.recibo.findMany({
      where: { estado: 'PENDIENTE_ANCLAJE' },
      select: { id: true },
    });
    if (pendientes.length === 0) {
      return;
    }
    console.log(
      `[e2e] Encolando ${pendientes.length} anclajes de corridas previas (prioridad baja)…`,
    );
    const cola = new Queue('anclaje-recibos', { connection: conexion });
    try {
      for (const { id } of pendientes) {
        await cola.add('anclar-recibo', { reciboId: id }, { jobId: id, priority: 1_000 });
      }
    } finally {
      await cola.close();
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function principal() {
  await limpiarColas();

  // Con `pnpm dev:infra` el nodo ya corre en el contenedor y `pnpm dev:chain` ya escribió el .env:
  // se reutilizan (redesplegar cambiaría la dirección del contrato de los recibos ya anclados).
  if (await rpcResponde()) {
    await exigirContratoDesplegado();
    console.log('[e2e] Nodo Hardhat en :8545 ya activo; se reutiliza con su despliegue.');
  } else {
    await levantarCadena();
  }

  await encolarAtraso();

  console.log('[e2e] Iniciando API y worker…');
  lanzar('node', ['dist/main.js'], { cwd: rutaApi });
  lanzar('node', ['dist/worker.js'], { cwd: rutaApi });

  setInterval(() => {}, 1 << 30);
}

async function levantarCadena() {
  console.log('[e2e] Iniciando nodo Hardhat…');
  lanzar('pnpm', [
    '--filter',
    '@oasis/contracts',
    'exec',
    'hardhat',
    'node',
    '--hostname',
    '127.0.0.1',
  ]);
  await esperarRpc();

  console.log('[e2e] Desplegando RegistroRecibos y otorgando REGISTRADOR_ROLE…');
  const despliegue = spawnSync('pnpm', ['dev:chain'], {
    cwd: raizRepo,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  });
  if (despliegue.status !== 0) {
    throw new Error('pnpm dev:chain falló');
  }
}

principal().catch((error) => {
  console.error('[e2e] Launcher falló:', error.message);
  apagar(1);
});
