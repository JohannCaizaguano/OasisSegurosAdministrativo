import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { PinoLogger } from 'nestjs-pino';

import { REDIS_CLIENT } from '../../../../infrastructure/redis/redis.module';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import type {
  RegistroTareasPort,
  ResultadoEjecucionTarea,
  TareaEjecutada,
} from '../../application/ports/registro-tareas.port';
import { TAREAS_SISTEMA } from '../../domain/tareas';

const PREFIJO_TAREA = 'sistema:tarea:';
const LLAVE_SOLICITUDES = 'sistema:tareas:solicitadas';
const LLAVE_LATIDO = 'sistema:worker:latido';
const TTL_LATIDO_SEGUNDOS = 90;

/** Redis con `maxRetriesPerRequest: null` deja los comandos colgados si el servidor no responde. */
function conRedis<T>(operacion: Promise<T>): Promise<T> {
  return conTiempoLimite(operacion, 'Redis');
}

/** Descarta lo corrupto: una entrada ilegible no puede romper el panel (HU-56). */
function aTareaEjecutada(valor: string): TareaEjecutada | null {
  let dato: unknown;
  try {
    dato = JSON.parse(valor);
  } catch {
    return null;
  }
  if (typeof dato !== 'object' || dato === null) return null;

  const { estado, detalle, duracionMs, ejecutadaEn } = dato as Record<string, unknown>;
  if (estado !== 'OK' && estado !== 'ERROR') return null;
  if (typeof ejecutadaEn !== 'string' || !Number.isFinite(Date.parse(ejecutadaEn))) return null;

  return {
    estado,
    ejecutadaEn,
    detalle: typeof detalle === 'string' ? detalle : null,
    duracionMs: typeof duracionMs === 'number' ? duracionMs : null,
  };
}

@Injectable()
export class RedisRegistroTareasAdapter implements RegistroTareasPort {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RedisRegistroTareasAdapter.name);
  }

  async registrar(nombre: string, resultado: ResultadoEjecucionTarea): Promise<void> {
    try {
      await conRedis(
        this.redis.set(
          `${PREFIJO_TAREA}${nombre}`,
          JSON.stringify({ ...resultado, ejecutadaEn: this.clock.ahora().toISOString() }),
        ),
      );
    } catch (error) {
      // El registro de la tarea nunca debe tumbar la ejecución que acaba de terminar.
      this.logger.warn({ tarea: nombre, err: error }, 'No se pudo registrar la ejecución');
    }
  }

  async leerUltimas(): Promise<Record<string, TareaEjecutada>> {
    // Solo el catálogo: unas pocas llaves, sin `KEYS` sobre toda la base.
    const valores = await conRedis(
      this.redis.mget(TAREAS_SISTEMA.map((tarea) => `${PREFIJO_TAREA}${tarea.nombre}`)),
    );
    const ultimas: Record<string, TareaEjecutada> = {};
    TAREAS_SISTEMA.forEach((tarea, indice) => {
      const valor = valores[indice];
      const ultima = valor ? aTareaEjecutada(valor) : null;
      if (ultima) {
        ultimas[tarea.nombre] = ultima;
      }
    });
    return ultimas;
  }

  async solicitarEjecucion(nombre: string): Promise<void> {
    await conRedis(this.redis.rpush(LLAVE_SOLICITUDES, nombre));
  }

  async tomarSolicitudes(cantidad: number): Promise<string[]> {
    const solicitadas: string[] = [];
    for (let indice = 0; indice < cantidad; indice += 1) {
      const nombre = await conRedis(this.redis.lpop(LLAVE_SOLICITUDES));
      if (nombre === null) break;
      solicitadas.push(nombre);
    }
    return solicitadas;
  }

  async registrarLatido(): Promise<void> {
    await conRedis(
      this.redis.set(LLAVE_LATIDO, this.clock.ahora().toISOString(), 'EX', TTL_LATIDO_SEGUNDOS),
    );
  }

  leerLatido(): Promise<string | null> {
    return conRedis(this.redis.get(LLAVE_LATIDO));
  }
}
