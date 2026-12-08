import type { ReenviarCorreoReciboRespuesta } from '@oasis/shared';

import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { fechaParaCorreo } from '../../../notificaciones/domain/correo';
import type { RecibosRepositoryPort } from '../ports/recibos.repository.port';

export class ReenviarCorreoReciboUseCase {
  constructor(
    private readonly recibos: RecibosRepositoryPort,
    private readonly colaNotificaciones: ColaNotificacionesPort,
  ) {}

  async ejecutar(reciboId: string): Promise<ReenviarCorreoReciboRespuesta> {
    const datos = await this.recibos.buscarDatosCorreo(reciboId);
    if (!datos) {
      throw new NoEncontradoError('Recibo', reciboId);
    }
    if (datos.anonimizadoEn !== null) {
      throw new ReglaNegocioError('No se puede reenviar el correo de un recibo anonimizado', {
        motivo: 'RECIBO_ANONIMIZADO',
      });
    }
    if (datos.estadoPago !== 'VALIDADO') {
      throw new ReglaNegocioError('Solo se puede reenviar el correo de recibos con pago validado', {
        motivo: 'PAGO_NO_VALIDADO',
      });
    }

    const para = datos.clienteEmail.trim();
    if (!para) {
      return { correoEnviado: false };
    }

    await this.colaNotificaciones.encolar({
      plantilla: 'pago-validado',
      para,
      datos: {
        nombre: datos.clienteNombre,
        numeroPoliza: datos.numeroPoliza,
        monto: datos.monto,
        fechaPago: fechaParaCorreo(datos.fechaPago),
        codigoRecibo: datos.codigo,
      },
    });

    return { correoEnviado: true };
  }
}
