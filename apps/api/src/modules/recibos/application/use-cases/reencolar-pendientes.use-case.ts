import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ColaAnclajePort } from '../ports/cola-anclaje.port';
import type { RecibosRepositoryPort } from '../ports/recibos.repository.port';

const ANTIGUEDAD_MINIMA_MS = 60_000;
// ponytail: la base no marca la anulación en cadena; techo, 24 h de reintentos por recibo;
// salida, una columna `anuladoEnCadenaEn` que la escriba el worker.
const VENTANA_ANULACIONES_MS = 24 * 60 * 60 * 1000;

export interface ResultadoBarrido {
  reencolados: number;
  pendientes: number;
  anulaciones: number;
}

/**
 * Barrido periódico del outbox: reencola los recibos que sigan en
 * PENDIENTE_ANCLAJE con más de 60 s de antigüedad. El jobId = reciboId evita
 * duplicados. También reencola las anulaciones recientes cuyo job se perdió o falló.
 */
export class ReencolarPendientesUseCase {
  constructor(
    private readonly recibos: RecibosRepositoryPort,
    private readonly cola: ColaAnclajePort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(): Promise<ResultadoBarrido> {
    const corte = new Date(this.clock.ahora().getTime() - ANTIGUEDAD_MINIMA_MS);
    const pendientes = await this.recibos.listarPendientes(corte);

    for (const recibo of pendientes) {
      // Sin retirar el job previo, un recibo cuyo job ya terminó no volvería a
      // encolarse.
      await this.cola.desencolarAnclaje(recibo.id);
      await this.cola.encolarAnclaje(recibo.id);
    }

    const ahora = this.clock.ahora().getTime();
    const anuladas = await this.recibos.listarAnulacionesPorConfirmar(
      new Date(ahora - VENTANA_ANULACIONES_MS),
      corte,
    );
    for (const recibo of anuladas) {
      if (recibo.motivoHash) {
        await this.cola.reencolarAnulacionPerdida(recibo.id, recibo.motivoHash);
      }
    }

    return {
      anulaciones: anuladas.length,
      reencolados: pendientes.length,
      pendientes: await this.recibos.contarPendientes(),
    };
  }
}
