import type Redis from 'ioredis';

/** Deja una cola de BullMQ vacía antes de levantar el worker de la prueba (T21). */
export async function limpiarCola(redis: Redis, nombre: string): Promise<void> {
  const claves = await redis.keys(`bull:${nombre}:*`);
  if (claves.length > 0) {
    await redis.del(...claves);
  }
}
