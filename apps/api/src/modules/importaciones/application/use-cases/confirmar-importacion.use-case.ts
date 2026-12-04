import type { ErrorImportacion, ResumenImportacion } from '@oasis/shared';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import { resolverClientes, resolverPolizas } from '../../domain/reglas-importacion';
import type { AlmacenVistaPreviaPort } from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';

/**
 * D10: confirma una vista previa del mismo usuario. Revalida la unicidad (pudo cambiar en los
 * 30 minutos), inserta por lotes y deja el resumen en `Importacion`; lo que falle pasa a `errores`.
 */
export class ConfirmarImportacionUseCase {
  constructor(
    private readonly almacen: AlmacenVistaPreviaPort,
    private readonly importaciones: ImportacionesRepositoryPort,
  ) {}

  async ejecutar(id: string, usuarioId: string): Promise<ResumenImportacion> {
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

    const referencias = await this.importaciones.buscarReferencias({
      identificaciones:
        vista.tipo === 'CLIENTES'
          ? vista.validas.map((fila) => fila.datos.identificacion)
          : vista.validas.map((fila) => fila.datos.identificacionCliente),
      numeros: vista.tipo === 'POLIZAS' ? vista.validas.map((fila) => fila.datos.numero) : [],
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
