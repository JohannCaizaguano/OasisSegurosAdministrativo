import { POLITICA_DATOS_VERSION } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import type { AceptacionPoliticaRepositoryPort } from '../ports/aceptacion-politica.repository.port';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort } from '../ports/emisor-tokens.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { renovarSesion, type ResultadoSesionRenovada } from './renovar-sesion';

/** HU-33 (D4): acepta la versión vigente, deja constancia en el historial y renueva los tokens. */
export class AceptarPoliticaUseCase {
  constructor(
    private readonly usuarios: UsuarioAuthRepositoryPort,
    private readonly aceptaciones: AceptacionPoliticaRepositoryPort,
    private readonly sesiones: AlmacenSesionesPort,
    private readonly emisor: EmisorTokensPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(
    usuarioId: string,
    sidVigente: string,
    version: string,
    ip: string | null,
  ): Promise<ResultadoSesionRenovada> {
    if (version !== POLITICA_DATOS_VERSION) {
      throw new ReglaNegocioError('La versión de la política no es la vigente', {
        campo: 'version',
        motivo: 'VERSION_POLITICA_INVALIDA',
      });
    }
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) {
      throw new NoEncontradoError('Usuario', usuarioId);
    }

    const aceptadaEn = this.clock.ahora();
    await this.aceptaciones.registrar({ usuarioId, version, aceptadaEn, ip });
    usuario.marcarPoliticaAceptada(version, aceptadaEn.toISOString());
    // D4: tokens nuevos con `pp` en false; el access token anterior deja de valer.
    const tokens = await renovarSesion(this.emisor, this.sesiones, usuario, sidVigente);
    return { usuario, tokens };
  }
}
