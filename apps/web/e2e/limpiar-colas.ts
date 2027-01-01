import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve } from 'node:path';

/**
 * Limpieza de las colas BullMQ antes y después de la corrida. El API de las pruebas
 * valida pagos sin worker global; sin borrar las claves, el worker arranca con el atraso
 * de corridas anteriores y su concurrencia 1 retrasa los anclajes que observan los e2e.
 * Se habla RESP directo para no agregar `ioredis` a la SPA.
 */
const PATRONES = ['bull:anclaje-recibos:*', 'bull:notificaciones:*'];

interface Credenciales {
  host: string;
  port: number;
  password?: string;
  entorno?: string;
}

/** Un Redis fuera de la máquina puede ser compartido o de producción: nunca se limpia. */
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const ENTORNOS_SEGUROS = new Set(['development', 'test']);

type Respuesta = string | number | null | Respuesta[];

function valorDe(env: string, clave: string): string | undefined {
  return (
    new RegExp(`^${clave}=(.*)$`, 'm')
      .exec(env)?.[1]
      ?.trim()
      .replace(/^["']|["']$/g, '') || undefined
  );
}

/** Credenciales del Redis de `compose.dev.yaml`, con `apps/api/.env` como fuente. */
function credenciales(): Credenciales {
  const candidatos = [
    resolve(process.cwd(), '../api/.env'),
    resolve(process.cwd(), 'apps/api/.env'),
  ];
  let env = '';
  const ruta = candidatos.find((candidato) => existsSync(candidato));
  if (ruta) {
    env = readFileSync(ruta, 'utf8');
  }
  const tieneClaveEnEnv = /^REDIS_PASSWORD=/m.test(env);
  const password =
    process.env.REDIS_PASSWORD !== undefined
      ? process.env.REDIS_PASSWORD || undefined
      : tieneClaveEnEnv
        ? valorDe(env, 'REDIS_PASSWORD')
        : 'dev_redis_password';
  return {
    host: process.env.REDIS_HOST ?? valorDe(env, 'REDIS_HOST') ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? valorDe(env, 'REDIS_PORT') ?? 6379),
    password,
    entorno: process.env.NODE_ENV ?? valorDe(env, 'NODE_ENV'),
  };
}

/** Aborta antes de borrar si el destino no es un Redis local de desarrollo o pruebas. */
function verificarDestino(conexion: Credenciales): void {
  const problemas: string[] = [];
  if (!HOSTS_LOCALES.has(conexion.host.toLowerCase())) {
    problemas.push(`el host «${conexion.host}» no es local`);
  }
  if (!conexion.entorno || !ENTORNOS_SEGUROS.has(conexion.entorno)) {
    problemas.push(`NODE_ENV «${conexion.entorno ?? 'sin definir'}» no es development ni test`);
  }
  if (problemas.length > 0) {
    throw new Error(
      `[e2e] Limpieza de colas abortada: ${problemas.join('; ')}. ` +
        'Solo se borran colas BullMQ en un Redis local de desarrollo o pruebas.',
    );
  }
}

function comando(partes: string[]): string {
  const cabecera = `*${partes.length}\r\n`;
  const cuerpo = partes.map((parte) => `$${Buffer.byteLength(parte)}\r\n${parte}\r\n`).join('');
  return cabecera + cuerpo;
}

/** Lee una respuesta RESP completa desde `posicion`; `null` si aún faltan bytes. */
function leerRespuesta(datos: string, posicion: number): { valor: Respuesta; fin: number } | null {
  const finLinea = datos.indexOf('\r\n', posicion);
  if (finLinea === -1) return null;
  const tipo = datos[posicion];
  const contenido = datos.slice(posicion + 1, finLinea);
  const siguiente = finLinea + 2;

  if (tipo === '+') return { valor: contenido, fin: siguiente };
  if (tipo === '-') throw new Error(`Redis respondió: ${contenido}`);
  if (tipo === ':') return { valor: Number(contenido), fin: siguiente };
  if (tipo === '$') {
    const largo = Number(contenido);
    if (largo === -1) return { valor: null, fin: siguiente };
    if (datos.length < siguiente + largo + 2) return null;
    return { valor: datos.slice(siguiente, siguiente + largo), fin: siguiente + largo + 2 };
  }
  if (tipo === '*') {
    const cuantos = Number(contenido);
    if (cuantos === -1) return { valor: null, fin: siguiente };
    const valores: Respuesta[] = [];
    let cursor = siguiente;
    for (let i = 0; i < cuantos; i += 1) {
      const leido = leerRespuesta(datos, cursor);
      if (!leido) return null;
      valores.push(leido.valor);
      cursor = leido.fin;
    }
    return { valor: valores, fin: cursor };
  }
  throw new Error(`Redis: respuesta inesperada «${tipo}»`);
}

function enviar(conexion: Credenciales, comandos: string[][]): Promise<Respuesta[]> {
  return new Promise((resolver, rechazar) => {
    const socket = connect({ host: conexion.host, port: conexion.port });
    let datos = '';
    let pendientes = comandos.length;
    const respuestas: Respuesta[] = [];

    const fallar = (error: Error) => {
      socket.destroy();
      rechazar(error);
    };

    socket.setEncoding('utf8');
    socket.once('error', fallar);
    socket.once('connect', () => socket.write(comandos.map(comando).join('')));
    socket.on('data', (trozo: string) => {
      datos += trozo;
      try {
        while (pendientes > 0) {
          const leida = leerRespuesta(datos, 0);
          if (!leida) return;
          respuestas.push(leida.valor);
          datos = datos.slice(leida.fin);
          pendientes -= 1;
        }
        socket.destroy();
        resolver(respuestas);
      } catch (error) {
        fallar(error instanceof Error ? error : new Error(String(error)));
      }
    });
    socket.once('close', () => {
      if (pendientes > 0) {
        rechazar(new Error('Redis cerró la conexión antes de responder toda la limpieza'));
      }
    });
  });
}

/** Borra los jobs, esperas y locks de anclaje y notificaciones que dejaron otras corridas. */
export async function limpiarColas(): Promise<void> {
  const conexion = credenciales();
  verificarDestino(conexion);
  const autenticacion: string[][] = conexion.password ? [['AUTH', conexion.password]] : [];
  const respuestas = await enviar(conexion, [
    ...autenticacion,
    ...PATRONES.map((patron) => ['KEYS', patron]),
  ]);
  const claves = respuestas.slice(autenticacion.length).flat() as string[];

  if (claves.length > 0) {
    await enviar(conexion, [...autenticacion, ['DEL', ...claves]]);
  }
  console.log(`[e2e] Colas de anclaje y notificaciones limpias (${claves.length} claves).`);
}
