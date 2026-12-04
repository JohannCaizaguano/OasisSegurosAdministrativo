import type { VistaPreviaImportacion } from '@oasis/shared';
import { randomUUID } from 'node:crypto';

import { ArchivoDemasiadoGrandeError } from '../../../../shared-kernel/domain-error';
import { demasiadasFilas, encabezadosInvalidos } from '../../domain/errores';
import { mapearYValidar } from '../../domain/filas';
import { MAX_BYTES_ARCHIVO, MAX_FILAS_IMPORTACION } from '../../domain/limites';
import { resolverClientes, resolverPolizas } from '../../domain/reglas-importacion';
import type {
  AlmacenVistaPreviaPort,
  VistaPreviaGuardada,
} from '../ports/almacen-vista-previa.port';
import type { ImportacionesRepositoryPort } from '../ports/importaciones.repository.port';
import type { ArchivoImportado, LectorHojasPort } from '../ports/lector-hojas.port';

export interface EntradaVistaPrevia {
  tipo: VistaPreviaGuardada['tipo'];
  usuarioId: string;
  archivo: ArchivoImportado;
}

/**
 * D9: lee el archivo en memoria, valida las filas con las reglas del registro manual, comprueba
 * la unicidad contra la base y guarda la vista previa en Redis para confirmarla después.
 */
export class VistaPreviaImportacionUseCase {
  constructor(
    private readonly lector: LectorHojasPort,
    private readonly almacen: AlmacenVistaPreviaPort,
    private readonly importaciones: ImportacionesRepositoryPort,
  ) {}

  async ejecutar(entrada: EntradaVistaPrevia): Promise<VistaPreviaImportacion> {
    if (entrada.archivo.contenido.length > MAX_BYTES_ARCHIVO) {
      throw new ArchivoDemasiadoGrandeError();
    }

    const hoja = await this.lector.leer(entrada.archivo);
    if (hoja.filasDeDatos > MAX_FILAS_IMPORTACION) {
      throw demasiadasFilas();
    }

    const resultado = mapearYValidar(hoja, entrada.tipo);
    if (resultado.faltantes.length > 0) {
      throw encabezadosInvalidos(resultado.faltantes);
    }

    const referencias = await this.importaciones.buscarReferencias({
      identificaciones:
        resultado.tipo === 'CLIENTES'
          ? resultado.filas.map((fila) => fila.datos.identificacion)
          : resultado.filas.map((fila) => fila.datos.identificacionCliente),
      numeros: resultado.tipo === 'POLIZAS' ? resultado.filas.map((fila) => fila.datos.numero) : [],
    });

    const id = randomUUID();
    const total = resultado.total;

    if (resultado.tipo === 'CLIENTES') {
      const { validas, errores } = resolverClientes(resultado.filas, referencias);
      const todos = [...resultado.errores, ...errores];
      await this.almacen.guardar(id, {
        usuarioId: entrada.usuarioId,
        tipo: 'CLIENTES',
        archivoNombre: entrada.archivo.nombre,
        total,
        validas,
        errores: todos,
      });
      return { id, total, validas: validas.map((fila) => fila.datos), errores: todos };
    }

    const { validas, errores } = resolverPolizas(resultado.filas, referencias);
    const todos = [...resultado.errores, ...errores];
    await this.almacen.guardar(id, {
      usuarioId: entrada.usuarioId,
      tipo: 'POLIZAS',
      archivoNombre: entrada.archivo.nombre,
      total,
      validas,
      errores: todos,
    });
    return { id, total, validas: validas.map((fila) => fila.datos), errores: todos };
  }
}
