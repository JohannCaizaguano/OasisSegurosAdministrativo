import { Inject, Injectable } from '@nestjs/common';
import { TTL_SESION_SEGUNDOS } from '@oasis/shared';
import type Redis from 'ioredis';
import { PinoLogger } from 'nestjs-pino';

import { REDIS_CLIENT } from '../../../../infrastructure/redis/redis.module';
import { ErrorDependenciaExterna } from '../../../../shared-kernel/domain-error';
import { conTiempoLimite } from '../../../../shared-kernel/tiempo-limite';
import type {
  AlmacenSesionesPort,
  MetadatosSesionEntrada,
  RegistroSesionActiva,
  ResultadoRotacion,
} from '../../application/ports/almacen-sesiones.port';

const PREFIJO = 'sesion:';
const PREFIJO_META = 'sesion:meta:';

interface MetadatosPersistidos {
  ipRed: string | null;
  dispositivo: string | null;
  creadaEn: string;
  ultimaActividadEn: string;
}

/** 1 rotó, 0 la sesión no existe, -1 el `jti` no es el vigente y la sesión se borra. Atómico. */
const ROTAR = `
local vigente = redis.call('GET', KEYS[1])
if not vigente then
  return 0
end
if vigente ~= ARGV[1] then
  redis.call('DEL', KEYS[1])
  return -1
end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1
`;

@Injectable()
export class RedisAlmacenSesionesAdapter implements AlmacenSesionesPort {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RedisAlmacenSesionesAdapter.name);
  }

  async abrir(
    usuarioId: string,
    sid: string,
    jti: string,
    metadatos?: MetadatosSesionEntrada,
  ): Promise<void> {
    const ahora = new Date().toISOString();
    const meta: MetadatosPersistidos = {
      ipRed: metadatos?.ipRed ?? null,
      dispositivo: metadatos?.dispositivo ?? null,
      creadaEn: ahora,
      ultimaActividadEn: ahora,
    };
    await this.conFalloCerrado(
      Promise.all([
        this.redis.set(this.clave(usuarioId, sid), jti, 'EX', TTL_SESION_SEGUNDOS),
        this.redis.set(
          this.claveMeta(usuarioId, sid),
          JSON.stringify(meta),
          'EX',
          TTL_SESION_SEGUNDOS,
        ),
      ]),
    );
  }

  async rotar(
    usuarioId: string,
    sid: string,
    jtiPresentado: string,
    jtiNuevo: string,
  ): Promise<ResultadoRotacion> {
    const resultado = await this.conFalloCerrado(
      this.redis.eval(
        ROTAR,
        1,
        this.clave(usuarioId, sid),
        jtiPresentado,
        jtiNuevo,
        String(TTL_SESION_SEGUNDOS),
      ),
    );
    if (resultado === 1) {
      await this.actualizarUltimaActividad(usuarioId, sid);
      return 'ROTADA';
    }
    if (resultado === -1) {
      await this.conFalloCerrado(this.redis.del(this.claveMeta(usuarioId, sid)));
      return 'REUTILIZADA';
    }
    return 'EXPIRADA';
  }

  async tocar(usuarioId: string, sid: string): Promise<boolean> {
    const existe = await this.conFalloCerrado(
      this.redis.expire(this.clave(usuarioId, sid), TTL_SESION_SEGUNDOS),
    );
    if (existe === 1) {
      await this.conFalloCerrado(
        this.redis.expire(this.claveMeta(usuarioId, sid), TTL_SESION_SEGUNDOS),
      );
      return true;
    }
    return false;
  }

  async cerrar(usuarioId: string, sid: string): Promise<void> {
    await this.conFalloCerrado(
      this.redis.del(this.clave(usuarioId, sid), this.claveMeta(usuarioId, sid)),
    );
  }

  async cerrarDemas(usuarioId: string, sidVigente: string): Promise<void> {
    await this.conFalloCerrado(this.barrer(usuarioId, this.clave(usuarioId, sidVigente)));
  }

  async cerrarTodas(usuarioId: string): Promise<void> {
    await this.conFalloCerrado(this.barrer(usuarioId));
  }

  async listar(usuarioId: string): Promise<RegistroSesionActiva[]> {
    return this.conFalloCerrado(this.leerSesiones(usuarioId));
  }

  async existe(usuarioId: string, sid: string): Promise<boolean> {
    const count = await this.conFalloCerrado(this.redis.exists(this.clave(usuarioId, sid)));
    return count === 1;
  }

  private async leerSesiones(usuarioId: string): Promise<RegistroSesionActiva[]> {
    const prefijoUsuario = `${PREFIJO}${usuarioId}:`;
    const sids: string[] = [];
    const flujo = this.redis.scanStream({ match: `${prefijoUsuario}*`, count: 100 });
    for await (const llaves of flujo) {
      for (const llave of llaves as string[]) {
        const sid = llave.slice(prefijoUsuario.length);
        if (sid.length > 0) {
          sids.push(sid);
        }
      }
    }
    if (sids.length === 0) {
      return [];
    }
    const valores = await this.redis.mget(...sids.map((sid) => this.claveMeta(usuarioId, sid)));
    const respaldo = new Date().toISOString();
    return sids
      .map((sid, indice) => {
        const meta = this.parsearMeta(valores[indice], respaldo);
        return { sid, ...meta };
      })
      .sort((a, b) => b.ultimaActividadEn.localeCompare(a.ultimaActividadEn));
  }

  private async actualizarUltimaActividad(usuarioId: string, sid: string): Promise<void> {
    const ahora = new Date().toISOString();
    const claveMeta = this.claveMeta(usuarioId, sid);
    await this.conFalloCerrado(
      (async () => {
        const raw = await this.redis.get(claveMeta);
        const previa = this.parsearMeta(raw, ahora);
        const actualizada: MetadatosPersistidos = { ...previa, ultimaActividadEn: ahora };
        await this.redis.set(claveMeta, JSON.stringify(actualizada), 'EX', TTL_SESION_SEGUNDOS);
      })(),
    );
  }

  private parsearMeta(raw: string | null | undefined, respaldo: string): MetadatosPersistidos {
    if (!raw) {
      return {
        ipRed: null,
        dispositivo: null,
        creadaEn: respaldo,
        ultimaActividadEn: respaldo,
      };
    }
    try {
      const parsed = JSON.parse(raw) as Partial<MetadatosPersistidos>;
      return {
        ipRed: typeof parsed.ipRed === 'string' ? parsed.ipRed : null,
        dispositivo: typeof parsed.dispositivo === 'string' ? parsed.dispositivo : null,
        creadaEn: typeof parsed.creadaEn === 'string' ? parsed.creadaEn : respaldo,
        ultimaActividadEn:
          typeof parsed.ultimaActividadEn === 'string' ? parsed.ultimaActividadEn : respaldo,
      };
    } catch {
      return {
        ipRed: null,
        dispositivo: null,
        creadaEn: respaldo,
        ultimaActividadEn: respaldo,
      };
    }
  }

  private async barrer(usuarioId: string, excepto?: string): Promise<void> {
    const prefijoUsuario = `${PREFIJO}${usuarioId}:`;
    const flujo = this.redis.scanStream({ match: `${prefijoUsuario}*`, count: 100 });
    for await (const llaves of flujo) {
      const objetivo = excepto
        ? (llaves as string[]).filter((llave) => llave !== excepto)
        : (llaves as string[]);
      if (objetivo.length > 0) {
        const metas = objetivo.map((llave) =>
          this.claveMeta(usuarioId, llave.slice(prefijoUsuario.length)),
        );
        await this.redis.del(...objetivo, ...metas);
      }
    }
  }

  /** Falla cerrada: sin Redis no se puede operar con sesiones (D9). */
  private async conFalloCerrado<T>(operacion: Promise<T>): Promise<T> {
    try {
      return await conTiempoLimite(operacion, 'Redis');
    } catch (error: unknown) {
      // El 502 no dice si fue un tiempo límite, la conexión o el script: el log sí.
      this.logger.error({ err: error }, 'Fallo de Redis en el almacén de sesiones');
      throw new ErrorDependenciaExterna('No se pudo completar la operación con las sesiones');
    }
  }

  private clave(usuarioId: string, sid: string): string {
    return `${PREFIJO}${usuarioId}:${sid}`;
  }

  private claveMeta(usuarioId: string, sid: string): string {
    return `${PREFIJO_META}${usuarioId}:${sid}`;
  }
}
