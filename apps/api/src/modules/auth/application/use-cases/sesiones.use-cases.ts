import type { SesionActiva } from '@oasis/shared';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';

export class ListarSesionesActivasUseCase {
  constructor(private readonly sesiones: AlmacenSesionesPort) {}

  async ejecutar(usuarioId: string, sidActual: string): Promise<SesionActiva[]> {
    const lista = await this.sesiones.listar(usuarioId);
    return lista.map((sesion) => ({
      ...sesion,
      esActual: sesion.sid === sidActual,
    }));
  }
}

export class CerrarOtrasSesionesUseCase {
  constructor(private readonly sesiones: AlmacenSesionesPort) {}

  async ejecutar(usuarioId: string, sidActual: string): Promise<void> {
    await this.sesiones.cerrarDemas(usuarioId, sidActual);
  }
}

export class CerrarSesionPorSidUseCase {
  constructor(private readonly sesiones: AlmacenSesionesPort) {}

  async ejecutar(usuarioId: string, sid: string): Promise<void> {
    const pertenece = await this.sesiones.existe(usuarioId, sid);
    if (!pertenece) {
      throw new NoEncontradoError('Sesión', sid);
    }
    await this.sesiones.cerrar(usuarioId, sid);
  }
}
