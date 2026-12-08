import type {
  ActualizarMetodoPagoInput,
  CrearMetodoPagoInput,
  MetodoPagoDetalle,
} from '@oasis/shared';

import { ConflictoError, NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';

export class ListarMetodosPagoUseCase {
  constructor(private readonly pagos: PagosRepositoryPort) {}

  ejecutar(incluirInactivos: boolean): Promise<MetodoPagoDetalle[]> {
    return this.pagos.listarMetodosPago(incluirInactivos);
  }
}

export class CrearMetodoPagoUseCase {
  constructor(private readonly pagos: PagosRepositoryPort) {}

  async ejecutar(datos: CrearMetodoPagoInput): Promise<MetodoPagoDetalle> {
    const existente = await this.pagos.buscarMetodoPagoPorCodigoONombre(datos.codigo, datos.nombre);
    if (existente) {
      const esCodigo = existente.codigo === datos.codigo;
      throw new ConflictoError(
        esCodigo
          ? 'Ya existe un método de pago con ese código'
          : 'Ya existe un método de pago con ese nombre',
        {
          campo: esCodigo ? 'codigo' : 'nombre',
          motivo: esCodigo ? 'CODIGO_DUPLICADO' : 'NOMBRE_DUPLICADO',
        },
      );
    }
    return this.pagos.crearMetodoPago(datos);
  }
}

export class ActualizarMetodoPagoUseCase {
  constructor(private readonly pagos: PagosRepositoryPort) {}

  async ejecutar(id: string, datos: ActualizarMetodoPagoInput): Promise<MetodoPagoDetalle> {
    const actual = await this.pagos.buscarMetodoPagoPorId(id);
    if (!actual) {
      throw new NoEncontradoError('Método de pago', id);
    }
    if (datos.nombre !== undefined && datos.nombre !== actual.nombre) {
      const conflicto = await this.pagos.buscarMetodoPagoPorCodigoONombre(
        undefined,
        datos.nombre,
        id,
      );
      if (conflicto) {
        throw new ConflictoError('Ya existe un método de pago con ese nombre', {
          campo: 'nombre',
          motivo: 'NOMBRE_DUPLICADO',
        });
      }
    }
    return this.pagos.actualizarMetodoPago(id, datos);
  }
}

export class CambiarEstadoMetodoPagoUseCase {
  constructor(private readonly pagos: PagosRepositoryPort) {}

  async ejecutar(id: string, activo: boolean): Promise<MetodoPagoDetalle> {
    const actual = await this.pagos.buscarMetodoPagoPorId(id);
    if (!actual) {
      throw new NoEncontradoError('Método de pago', id);
    }
    return this.pagos.actualizarMetodoPago(id, { activo });
  }
}
