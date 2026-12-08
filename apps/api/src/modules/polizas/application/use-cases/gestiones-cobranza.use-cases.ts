import type { CrearGestionCobranzaInput, GestionCobranza } from '@oasis/shared';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';

export class ListarGestionesCobranzaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(cuotaId: string): Promise<GestionCobranza[]> {
    if (!(await this.polizas.existeCuota(cuotaId))) {
      throw new NoEncontradoError('Cuota', cuotaId);
    }
    return this.polizas.listarGestionesCobranza(cuotaId);
  }
}

export class CrearGestionCobranzaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(
    cuotaId: string,
    usuarioId: string,
    datos: CrearGestionCobranzaInput,
  ): Promise<GestionCobranza> {
    if (!(await this.polizas.existeCuota(cuotaId))) {
      throw new NoEncontradoError('Cuota', cuotaId);
    }
    return this.polizas.crearGestionCobranza({
      cuotaId,
      creadoPorId: usuarioId,
      contactado: datos.contactado,
      nota: datos.nota,
      promesaPagoFecha: datos.promesaPagoFecha ?? null,
    });
  }
}
