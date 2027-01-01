import { fechaEnGuayaquil, type ErrorImportacion, type ResumenImportacion } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import {
  resolverClientes,
  resolverPagosAseguradora,
  resolverPolizas,
} from '../../domain/reglas-importacion';
import type { AlmacenVistaPreviaPort } from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';

export interface OpcionesConfirmarImportacion {
  resoluciones?: Record<string, string>;
}

/**
 * D10 y HU-50: confirma una vista previa del mismo usuario. Revalida la unicidad y reglas de
 * negocio (pudieron cambiar en los 30 minutos), inserta por lotes y deja el resumen en
 * `Importacion`; lo que falle pasa a `errores`.
 */
export class ConfirmarImportacionUseCase {
  constructor(
    private readonly almacen: AlmacenVistaPreviaPort,
    private readonly importaciones: ImportacionesRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(
    id: string,
    usuarioId: string,
    opciones: OpcionesConfirmarImportacion = {},
  ): Promise<ResumenImportacion> {
    const previa = await this.almacen.leer(id);
    // Un usuario distinto recibe el mismo 404 que una vista vencida: no se revela que existe, y
    // su intento no la consume.
    if (!previa || previa.usuarioId !== usuarioId) {
      throw new NoEncontradoError('Importación', id);
    }
    // La toma atómica deja pasar a una sola confirmación concurrente; la otra recibe 404.
    // ponytail: si la inserción falla después de tomarla, la vista se pierde y se vuelve a subir.
    const vista = await this.almacen.tomar(id);
    if (!vista) {
      throw new NoEncontradoError('Importación', id);
    }

    if (vista.tipo === 'PAGOS_ASEGURADORA') {
      const referencias = await this.importaciones.buscarReferenciasPagosAseguradora({
        aseguradoraId: vista.aseguradoraId,
        identificaciones: vista.validas.map((fila) => fila.datos.identificacionCliente),
        referencias: vista.validas.map((fila) => fila.datos.referencia),
      });
      if (!referencias.aseguradoraExiste || !referencias.aseguradoraActiva) {
        throw new ReglaNegocioError('La aseguradora seleccionada no está disponible', {
          motivo: 'ASEGURADORA_INACTIVA',
        });
      }
      if (!referencias.metodoDebitoBancarioId) {
        throw new ReglaNegocioError(
          'El método de pago Débito bancario no está disponible en el catálogo',
          { motivo: 'METODO_PAGO_NO_DISPONIBLE' },
        );
      }

      const hoy = fechaEnGuayaquil(this.clock.ahora());
      const resuelto = resolverPagosAseguradora(vista.validas, referencias, hoy, {
        resoluciones: opciones.resoluciones,
        exigirResolucion: true,
      });

      return this.importaciones.crearImportacionConPagos({
        archivoNombre: vista.archivoNombre,
        totalFilas: vista.total,
        usuarioId,
        aseguradoraId: vista.aseguradoraId,
        metodoPagoId: referencias.metodoDebitoBancarioId,
        pagos: resuelto.pagos,
        erroresPrevios: [...vista.errores, ...resuelto.errores],
      });
    }

    const referencias = await this.importaciones.buscarReferencias({
      identificaciones:
        vista.tipo === 'CLIENTES'
          ? vista.validas.map((fila) => fila.datos.identificacion)
          : vista.validas.map((fila) => fila.datos.identificacionCliente),
    });

    let importadas: number;
    let errores: ErrorImportacion[];
    if (vista.tipo === 'CLIENTES') {
      const resuelto = resolverClientes(vista.validas, referencias);
      const insercion = await this.importaciones.insertarClientes(resuelto.clientes);
      importadas = insercion.insertadas;
      errores = [...vista.errores, ...resuelto.errores, ...insercion.errores];
    } else {
      const resuelto = resolverPolizas(vista.validas, referencias);
      const insercion = await this.importaciones.insertarPolizas(resuelto.polizas);
      importadas = insercion.insertadas;
      errores = [...vista.errores, ...resuelto.errores, ...insercion.errores];
    }

    const resumen = await this.importaciones.crearImportacion({
      tipo: vista.tipo,
      archivoNombre: vista.archivoNombre,
      totalFilas: vista.total,
      importadas,
      conError: vista.total - importadas,
      usuarioId,
      resumen: { errores },
    });
    return resumen;
  }
}
