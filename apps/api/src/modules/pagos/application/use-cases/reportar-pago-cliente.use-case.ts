import { fechaEnGuayaquil, type ReportarPagoClienteInput } from '@oasis/shared';

import type { AlmacenArchivosPort } from '../../../../shared-kernel/almacen-archivos.port';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError, ValidacionError } from '../../../../shared-kernel/domain-error';
import type { Pago } from '../../domain/pago';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import { exigirMontoDentroDelSaldo, exigirPolizaVigente } from './pagos.use-cases';

export interface ComandoReportarPagoCliente {
  clienteId: string | null | undefined;
  usuarioId: string;
  datos: ReportarPagoClienteInput;
  archivo: {
    nombreOriginal: string;
    contenido: Buffer;
  };
}

export class ReportarPagoClienteUseCase {
  constructor(
    private readonly pagos: PagosRepositoryPort,
    private readonly almacen: AlmacenArchivosPort,
    private readonly clock: ClockPort = { ahora: () => new Date() },
  ) {}

  async ejecutar(comando: ComandoReportarPagoCliente): Promise<Pago> {
    if (!comando.clienteId) {
      throw new NoEncontradoError('Póliza', comando.datos.polizaId);
    }
    const pertenece = await this.pagos.polizaPerteneceACliente(
      comando.datos.polizaId,
      comando.clienteId,
    );
    if (!pertenece) {
      throw new NoEncontradoError('Póliza', comando.datos.polizaId);
    }

    await exigirPolizaVigente(
      this.pagos,
      comando.datos.polizaId,
      fechaEnGuayaquil(this.clock.ahora()),
    );
    await exigirMontoDentroDelSaldo(this.pagos, comando.datos.polizaId, comando.datos.monto);

    const metodo = await this.pagos.buscarMetodoPagoPorId(comando.datos.metodoPagoId);
    if (!metodo || !metodo.activo) {
      throw new ValidacionError('Método de pago no reconocido o inactivo', {
        campo: 'metodoPagoId',
        motivo: 'METODO_PAGO_INVALIDO',
      });
    }

    const guardado = await this.almacen.guardar(comando.archivo.contenido, 'comprobantes');
    try {
      return await this.pagos.crear({
        polizaId: comando.datos.polizaId,
        monto: comando.datos.monto,
        fechaPago: comando.datos.fechaPago,
        metodoPagoId: comando.datos.metodoPagoId,
        registradoPorId: comando.usuarioId,
        referencia: comando.datos.referencia,
        nota: comando.datos.nota ?? null,
        comprobanteRuta: guardado.rutaAlmacen,
        comprobanteNombre: comando.archivo.nombreOriginal,
        comprobanteMime: guardado.tipoMime,
      });
    } catch (error) {
      await this.almacen.eliminar(guardado.rutaAlmacen);
      throw error;
    }
  }
}

export class DescargarComprobantePagoUseCase {
  constructor(
    private readonly pagos: PagosRepositoryPort,
    private readonly almacen: AlmacenArchivosPort,
  ) {}

  async ejecutar(
    pagoId: string,
    opciones?: { clienteId?: string | null },
  ): Promise<{ nombreOriginal: string; tipoMime: string; contenido: Buffer }> {
    let pago: Pago | null;
    if (opciones?.clienteId !== undefined) {
      if (!opciones.clienteId) {
        throw new NoEncontradoError('Comprobante', pagoId);
      }
      pago = await this.pagos.buscarPorId(pagoId, opciones.clienteId);
    } else {
      pago = await this.pagos.buscarPorId(pagoId);
    }

    if (!pago || !pago.comprobanteRuta) {
      throw new NoEncontradoError('Comprobante', pagoId);
    }

    const contenido = await this.almacen.leer(pago.comprobanteRuta);
    return {
      nombreOriginal: pago.comprobanteNombre ?? 'comprobante',
      tipoMime: pago.comprobanteMime ?? 'application/octet-stream',
      contenido,
    };
  }
}
