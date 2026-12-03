import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { Recibo } from '../../domain/recibo';
import { reciboNoAnclado, reciboYaAnulado } from '../../domain/errores';
import type { ColaAnclajePort } from '../ports/cola-anclaje.port';
import type { HasherRecibosPort } from '../ports/hasher-recibos.port';
import type { RecibosRepositoryPort } from '../ports/recibos.repository.port';

export interface DatosAnulacion {
  motivo: string;
  anuladoPorId: string;
}

/**
 * HU-27 (D17): anula un recibo ANCLADO con su motivo. El pago se revierte en la misma transacción
 * del repositorio y la anulación on-chain se encola **después del commit** (D18), con el
 * `keccak256(motivo)` guardado en el recibo.
 */
export class AnularReciboUseCase {
  constructor(
    private readonly recibos: RecibosRepositoryPort,
    private readonly cola: ColaAnclajePort,
    private readonly hasher: HasherRecibosPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(reciboId: string, datos: DatosAnulacion): Promise<Recibo> {
    const recibo = await this.recibos.buscarPorId(reciboId);
    // D13: un recibo anonimizado ya no existe para el negocio.
    if (!recibo || recibo.estaAnonimizado()) {
      throw new NoEncontradoError('Recibo', reciboId);
    }
    if (recibo.estaAnulado()) {
      throw reciboYaAnulado();
    }
    if (!recibo.estaAnclado()) {
      throw reciboNoAnclado();
    }

    const motivoHash = this.hasher.hashTexto(datos.motivo);
    const anuladoEn = this.clock.ahora();
    recibo.anular(
      { motivo: datos.motivo, motivoHash, anuladoPorId: datos.anuladoPorId },
      anuladoEn,
    );
    const guardado = await this.recibos.anular({
      reciboId: recibo.id,
      pagoId: recibo.pagoId,
      motivo: datos.motivo,
      motivoHash,
      anuladoPorId: datos.anuladoPorId,
      anuladoEn,
    });

    // Fuera de la transacción: un fallo de la cola no deshace la anulación y el barrido o el
    // reintento manual pueden reencolarla.
    await this.cola.encolarAnulacion(guardado.id, motivoHash);
    return guardado;
  }
}
