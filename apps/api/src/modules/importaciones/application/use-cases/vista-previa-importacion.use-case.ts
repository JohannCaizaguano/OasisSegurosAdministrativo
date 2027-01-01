import { fechaEnGuayaquil, type VistaPreviaImportacion } from '@oasis/shared';
import { randomUUID } from 'node:crypto';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import {
  ArchivoDemasiadoGrandeError,
  NoEncontradoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import { demasiadasFilas, encabezadosInvalidos } from '../../domain/errores';
import { mapearYValidar } from '../../domain/filas';
import { MAX_BYTES_ARCHIVO, MAX_FILAS_IMPORTACION } from '../../domain/limites';
import {
  resolverClientes,
  resolverPagosAseguradora,
  resolverPolizas,
} from '../../domain/reglas-importacion';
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
  aseguradoraId?: string;
}

/**
 * D9 y HU-50: lee el archivo en memoria, valida las filas con las reglas del registro manual,
 * comprueba referencias y reglas de negocio contra la base y guarda la vista previa en Redis.
 */
export class VistaPreviaImportacionUseCase {
  constructor(
    private readonly lector: LectorHojasPort,
    private readonly almacen: AlmacenVistaPreviaPort,
    private readonly importaciones: ImportacionesRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(entrada: EntradaVistaPrevia): Promise<VistaPreviaImportacion> {
    if (entrada.archivo.contenido.length > MAX_BYTES_ARCHIVO) {
      throw new ArchivoDemasiadoGrandeError();
    }

    if (entrada.tipo === 'PAGOS_ASEGURADORA' && !entrada.aseguradoraId) {
      throw new ValidacionError('Debe seleccionar una aseguradora', [
        { path: ['aseguradoraId'], message: 'La aseguradora es obligatoria' },
      ]);
    }

    const hoja = await this.lector.leer(entrada.archivo);
    if (hoja.filasDeDatos > MAX_FILAS_IMPORTACION) {
      throw demasiadasFilas();
    }

    const resultado = mapearYValidar(hoja, entrada.tipo);
    if (resultado.faltantes.length > 0) {
      throw encabezadosInvalidos(resultado.faltantes);
    }

    const id = randomUUID();
    const total = resultado.total;

    if (resultado.tipo === 'PAGOS_ASEGURADORA') {
      const aseguradoraId = entrada.aseguradoraId!;
      const referencias = await this.importaciones.buscarReferenciasPagosAseguradora({
        aseguradoraId,
        identificaciones: resultado.filas.map((fila) => fila.datos.identificacionCliente),
        referencias: resultado.filas.map((fila) => fila.datos.referencia),
      });
      if (!referencias.aseguradoraExiste) {
        throw new NoEncontradoError('Aseguradora', aseguradoraId);
      }
      if (!referencias.aseguradoraActiva) {
        throw new ReglaNegocioError('La aseguradora seleccionada está inactiva', {
          motivo: 'ASEGURADORA_INACTIVA',
        });
      }

      const hoy = fechaEnGuayaquil(this.clock.ahora());
      const { validas, errores } = resolverPagosAseguradora(resultado.filas, referencias, hoy);
      const todos = [...resultado.errores, ...errores];
      await this.almacen.guardar(id, {
        usuarioId: entrada.usuarioId,
        tipo: 'PAGOS_ASEGURADORA',
        aseguradoraId,
        archivoNombre: entrada.archivo.nombre,
        total,
        validas,
        errores: todos,
      });
      return {
        id,
        total,
        aseguradoraId,
        validas: validas.map((fila) => fila.datos),
        errores: todos,
      };
    }

    const referencias = await this.importaciones.buscarReferencias({
      identificaciones:
        resultado.tipo === 'CLIENTES'
          ? resultado.filas.map((fila) => fila.datos.identificacion)
          : resultado.filas.map((fila) => fila.datos.identificacionCliente),
    });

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
