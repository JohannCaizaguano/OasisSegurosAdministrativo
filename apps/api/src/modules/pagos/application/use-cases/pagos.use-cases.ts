import { aCentavos, fechaEnGuayaquil } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import {
  NoEncontradoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { montoSuperaSaldo } from '../../domain/errores';
import type { Pago } from '../../domain/pago';
import type {
  ComandoCrearPago,
  FiltrosPagos,
  PaginaPagos,
  PagosRepositoryPort,
} from '../ports/pagos.repository.port';
import { notificarPago } from './notificar-pago';

/** RN-01/HU-66: exige VIGENTE y `fechaFin >= hoy` (Guayaquil), incluso antes de correr el cron. */
export async function exigirPolizaVigente(
  pagos: PagosRepositoryPort,
  polizaId: string,
  hoy: string,
): Promise<void> {
  const vigencia = await pagos.vigenciaPoliza(polizaId);
  if (vigencia === null) {
    throw new NoEncontradoError('Póliza', polizaId);
  }
  if (vigencia.estado !== 'VIGENTE' || vigencia.fechaFin < hoy) {
    throw new ReglaNegocioError('La póliza no está vigente y no admite pagos (RN-01)', {
      campo: 'polizaId',
      motivo: 'POLIZA_NO_VIGENTE',
    });
  }
}

/**
 * RN-02 (D7): se exige al registrar y otra vez al validar, contra el saldo de ese momento. La
 * comprobación definitiva la repite `validarYCrearRecibo` con las cuotas bloqueadas (D12).
 */
export async function exigirMontoDentroDelSaldo(
  pagos: PagosRepositoryPort,
  polizaId: string,
  monto: string,
): Promise<void> {
  const saldo = await pagos.saldoPoliza(polizaId);
  if (saldo === null) {
    throw new NoEncontradoError('Póliza', polizaId);
  }
  if (aCentavos(monto) > aCentavos(saldo)) {
    throw montoSuperaSaldo(saldo);
  }
}

export class CrearPagoUseCase {
  constructor(
    private readonly pagos: PagosRepositoryPort,
    private readonly clock: ClockPort = { ahora: () => new Date() },
  ) {}

  /** D14/HU-66 (RN-01): la póliza debe existir y estar vigente (estado y fechaFin >= hoy). */
  async ejecutar(datos: ComandoCrearPago): Promise<Pago> {
    await exigirPolizaVigente(this.pagos, datos.polizaId, fechaEnGuayaquil(this.clock.ahora()));
    await exigirMontoDentroDelSaldo(this.pagos, datos.polizaId, datos.monto);

    const metodo = await this.pagos.buscarMetodoPago(datos.metodo);
    if (!metodo) {
      throw new ValidacionError(`Método de pago no reconocido: ${datos.metodo}`);
    }
    const { metodo: _metodo, ...resto } = datos;
    return this.pagos.crear({ ...resto, metodoPagoId: metodo.id });
  }
}

export class ListarPagosUseCase {
  constructor(private readonly pagos: PagosRepositoryPort) {}

  ejecutar(filtros: FiltrosPagos): Promise<PaginaPagos> {
    return this.pagos.listar({ ...filtros, porValidarPrimero: true });
  }
}

export class RechazarPagoUseCase {
  constructor(
    private readonly pagos: PagosRepositoryPort,
    private readonly colaNotificaciones: ColaNotificacionesPort,
    private readonly registro: RegistroAplicacion,
  ) {}

  async ejecutar(
    pagoId: string,
    rechazadoPorId: string,
    cuando: Date,
    motivo: string,
  ): Promise<Pago> {
    const pago = await this.pagos.buscarPorId(pagoId);
    if (!pago) {
      throw new NoEncontradoError('Pago', pagoId);
    }
    if (!pago.puedeRechazarse()) {
      throw new ReglaNegocioError(`El pago ya está ${pago.estado.toLowerCase()}`);
    }
    const rechazado = await this.pagos.rechazar(pagoId, rechazadoPorId, cuando, motivo);
    // D16: después del commit; un fallo de la cola no cambia la respuesta.
    await notificarPago(this.colaNotificaciones, this.registro, rechazado, {
      plantilla: 'pago-rechazado',
      motivo,
    });
    return rechazado;
  }
}
