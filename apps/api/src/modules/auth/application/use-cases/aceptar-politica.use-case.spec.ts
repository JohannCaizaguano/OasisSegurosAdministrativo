import { POLITICA_DATOS_VERSION } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import { UsuarioCredenciales as UsuarioCredencialesClase } from '../../domain/usuario-credenciales';
import type { AceptacionPoliticaRepositoryPort } from '../ports/aceptacion-politica.repository.port';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort } from '../ports/emisor-tokens.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { AceptarPoliticaUseCase } from './aceptar-politica.use-case';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';
const SID = 'sid-1';
const IP = '10.0.0.1';
const AHORA = new Date('2026-12-03T15:00:00.000Z');

function crearUsuario(
  rol: 'ADMIN' | 'CLIENTE' = 'CLIENTE',
  politicaVersion: string | null = null,
): UsuarioCredenciales {
  return UsuarioCredencialesClase.reconstituir({
    id: USUARIO_ID,
    email: 'cliente@oasis.com',
    passwordHash: 'hash-argon2',
    rol,
    activo: true,
    clienteId: rol === 'CLIENTE' ? 'cliente-1' : null,
    nombre: 'Cliente Oasis',
    politicaVersion,
  });
}

function crearDependencias(usuario: UsuarioCredenciales | null) {
  const usuarios: UsuarioAuthRepositoryPort = {
    buscarPorEmail: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(usuario),
    actualizarPasswordHash: jest.fn(),
    actualizarPerfil: jest.fn(),
    registrarUltimoIngreso: jest.fn(),
  };
  const aceptaciones: AceptacionPoliticaRepositoryPort = {
    registrar: jest.fn().mockResolvedValue(undefined),
  };
  const sesiones: AlmacenSesionesPort = {
    abrir: jest.fn().mockResolvedValue(undefined),
    rotar: jest.fn(),
    tocar: jest.fn(),
    cerrar: jest.fn().mockResolvedValue(undefined),
    cerrarDemas: jest.fn(),
    cerrarTodas: jest.fn(),
    listar: jest.fn(),
    existe: jest.fn(),
  };
  const emisor: EmisorTokensPort = {
    emitir: jest.fn().mockResolvedValue({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      refreshJti: 'jti-2',
      familia: { sid: 'sid-2', expiraEn: 1_800_000_000 },
    }),
    verificarRefresh: jest.fn(),
  };
  const clock: ClockPort = { ahora: () => AHORA };
  return { usuarios, aceptaciones, sesiones, emisor, clock };
}

function crearCaso(deps: ReturnType<typeof crearDependencias>) {
  return new AceptarPoliticaUseCase(
    deps.usuarios,
    deps.aceptaciones,
    deps.sesiones,
    deps.emisor,
    deps.clock,
  );
}

describe('AceptarPoliticaUseCase (HU-33, D4)', () => {
  it('registra la versión vigente en el historial y renueva los tokens', async () => {
    const deps = crearDependencias(crearUsuario());
    const caso = crearCaso(deps);

    const resultado = await caso.ejecutar(USUARIO_ID, SID, POLITICA_DATOS_VERSION, IP);

    expect(deps.aceptaciones.registrar).toHaveBeenCalledWith({
      usuarioId: USUARIO_ID,
      version: POLITICA_DATOS_VERSION,
      aceptadaEn: AHORA,
      ip: IP,
    });
    expect(deps.emisor.emitir).toHaveBeenCalledWith(
      expect.objectContaining({ sub: USUARIO_ID, politicaPendiente: false }),
    );
    expect(deps.sesiones.abrir).toHaveBeenCalledWith(USUARIO_ID, 'sid-2', 'jti-2');
    expect(deps.sesiones.cerrar).toHaveBeenCalledWith(USUARIO_ID, SID);
    expect(resultado.tokens.accessToken).toBe('access-2');
  });

  it('con una versión que no es la vigente responde 422 VERSION_POLITICA_INVALIDA sin historial', async () => {
    const deps = crearDependencias(crearUsuario());
    const caso = crearCaso(deps);

    await expect(caso.ejecutar(USUARIO_ID, SID, '0.9', IP)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'version', motivo: 'VERSION_POLITICA_INVALIDA' },
    });
    expect(deps.aceptaciones.registrar).not.toHaveBeenCalled();
    expect(deps.usuarios.buscarPorId).not.toHaveBeenCalled();
    expect(deps.emisor.emitir).not.toHaveBeenCalled();
  });

  it('un CLIENTE sin política queda con politicaPendiente en false después de aceptar', async () => {
    const usuario = crearUsuario('CLIENTE', null);
    const deps = crearDependencias(usuario);
    const caso = crearCaso(deps);
    expect(usuario.politicaPendiente).toBe(true);

    const resultado = await caso.ejecutar(USUARIO_ID, SID, POLITICA_DATOS_VERSION, null);

    expect(resultado.usuario.politicaPendiente).toBe(false);
    expect(resultado.usuario.politicaVersion).toBe(POLITICA_DATOS_VERSION);
    expect(deps.emisor.emitir).toHaveBeenCalledWith(
      expect.objectContaining({ politicaPendiente: false }),
    );
  });

  it('con un usuario inexistente lanza NoEncontradoError y no escribe historial', async () => {
    const deps = crearDependencias(null);
    const caso = crearCaso(deps);

    await expect(caso.ejecutar(USUARIO_ID, SID, POLITICA_DATOS_VERSION, IP)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.aceptaciones.registrar).not.toHaveBeenCalled();
    expect(deps.emisor.emitir).not.toHaveBeenCalled();
  });
});
