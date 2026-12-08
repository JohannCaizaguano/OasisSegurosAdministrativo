import Redis from 'ioredis';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function valor(env: string, clave: string, porDefecto?: string): string | undefined {
  return (
    new RegExp(`^${clave}=(.*)$`, 'm')
      .exec(env)?.[1]
      ?.trim()
      .replace(/^["']|["']$/g, '') ?? porDefecto
  );
}

/**
 * BullMQ conserva los jobs entre corridas; con el worker detenido se borran para que la
 * suite no arranque con la cola saturada y el barrido reencole el atraso.
 */
export default async function limpiarColas(): Promise<void> {
  const env = readFileSync(resolve(__dirname, '../.env'), 'utf8');
  const redis = new Redis({
    host: valor(env, 'REDIS_HOST', '127.0.0.1'),
    port: Number(valor(env, 'REDIS_PORT', '6379')),
    password: valor(env, 'REDIS_PASSWORD'),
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
  } finally {
    redis.disconnect();
  }
}
