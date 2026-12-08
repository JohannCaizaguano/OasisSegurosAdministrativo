import { fechaEnGuayaquil, type ActualizarPagoInput } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import {
  NoEncontradoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import type { Pago } from '../../domain/pago';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import { exigirMontoDentroDelSaldo, exigirPolizaVigente } from './pagos.use-cases';

export class ActualizarPagoUseCase {
  constructor(
    private readonly pagos: PagosRepositoryPort,
    private readonly clock: ClockPort = { ahora: () => new Date() },
  ) {}

  async ejecutar(pagoId: string, datos: ActualizarPagoInput): Promise<Pago> {
    const pago = await this.pagos.buscarPorId(pagoId);
    if (!pago) {
      throw new NoEncontradoError('Pago', pagoId);
    }
    if (!pago.puedeEditarse()) {
      throw new ReglaNegocioError('Solo se pueden editar pagos en estado registrado (RN-03)', {
        campo: 'estado',
        motivo: 'PAGO_NO_EDITABLE',
      });
    }

    await exigirPolizaVigente(this.pagos, pago.polizaId, fechaEnGuayaquil(this.clock.ahora()));
    await exigirMontoDentroDelSaldo(this.pagos, pago.polizaId, datos.monto ?? pago.monto);

    if (datos.metodoPagoId !== undefined) {
      const metodo = await this.pagos.buscarMetodoPagoPorId(datos.metodoPagoId);
      if (!metodo || !metodo.activo) {
        throw new ValidacionError('Método de pago no reconocido o inactivo', {
          campo: 'metodoPagoId',
          motivo: 'METODO_PAGO_INVALIDO',
        });
      }
    }

    return this.pagos.actualizar(pagoId, datos);
  }
}
