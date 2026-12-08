import type { ActualizarRamoInput, CrearRamoInput, RamoDetalle } from '@oasis/shared';

import { ConflictoError, NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';

export class ListarRamosCatalogoUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  ejecutar(incluirInactivos: boolean): Promise<RamoDetalle[]> {
    return this.polizas.listarRamosCatalogo(incluirInactivos);
  }
}

export class CrearRamoUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(datos: CrearRamoInput): Promise<RamoDetalle> {
    const existente = await this.polizas.buscarRamoPorCodigoONombre(datos.codigo, datos.nombre);
    if (existente) {
      const esCodigo = existente.codigo === datos.codigo;
      throw new ConflictoError(
        esCodigo ? 'Ya existe un ramo con ese código' : 'Ya existe un ramo con ese nombre',
        {
          campo: esCodigo ? 'codigo' : 'nombre',
          motivo: esCodigo ? 'CODIGO_DUPLICADO' : 'NOMBRE_DUPLICADO',
        },
      );
    }
    return this.polizas.crearRamo(datos);
  }
}

export class ActualizarRamoUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(id: string, datos: ActualizarRamoInput): Promise<RamoDetalle> {
    const actual = await this.polizas.buscarRamoPorId(id);
    if (!actual) {
      throw new NoEncontradoError('Ramo', id);
    }
    if (datos.nombre !== undefined && datos.nombre !== actual.nombre) {
      const conflicto = await this.polizas.buscarRamoPorCodigoONombre(undefined, datos.nombre, id);
      if (conflicto) {
        throw new ConflictoError('Ya existe un ramo con ese nombre', {
          campo: 'nombre',
          motivo: 'NOMBRE_DUPLICADO',
        });
      }
    }
    return this.polizas.actualizarRamo(id, datos);
  }
}

export class CambiarEstadoRamoUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(id: string, activo: boolean): Promise<RamoDetalle> {
    const actual = await this.polizas.buscarRamoPorId(id);
    if (!actual) {
      throw new NoEncontradoError('Ramo', id);
    }
    return this.polizas.actualizarRamo(id, { activo });
  }
}
