import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { ErrorDependenciaExterna } from '../../../../shared-kernel/domain-error';
import type { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import { UsuarioCredenciales as UsuarioCredencialesClase } from '../../domain/usuario-credenciales';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort } from '../ports/emisor-tokens.port';
import type { HasherPort } from '../ports/hasher.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { CambiarContrasenaUseCase } from './cambiar-contrasena.use-case';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';
const SID = 'sid-1';

/** D2: la cuenta nace con contraseña temporal, así que `dc` viaja en el token hasta cambiarla. */
function crearUsuario(): UsuarioCredenciales {
  return UsuarioCredencialesClase.reconstituir({
    id: USUARIO_ID,
    email: 'admin@oasis.com',
    passwordHash: 'hash-viejo',
    rol: 'ADMIN',
    activo: true,
    clienteId: null,
    nombre: 'admin@oasis.com',
    debeCambiarContrasena: true,
  });
}

function crearDependencias(usuario: UsuarioCredenciales | null, actualValida = true) {
  const usuarios: UsuarioAuthRepositoryPort = {
    buscarPorEmail: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(usuario),
    actualizarPasswordHash: jest.fn().mockResolvedValue(undefined),
    actualizarPerfil: jest.fn(),
    registrarUltimoIngreso: jest.fn(),
  };
  const hasher: HasherPort = {
    hashear: jest.fn().mockResolvedValue('hash-nuevo'),
    verificar: jest.fn().mockResolvedValue(actualValida),
  };
  const sesiones: AlmacenSesionesPort = {
    abrir: jest.fn().mockResolvedValue(undefined),
    rotar: jest.fn(),
    tocar: jest.fn(),
    cerrar: jest.fn().mockResolvedValue(undefined),
    cerrarDemas: jest.fn().mockResolvedValue(undefined),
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
  return { usuarios, hasher, sesiones, emisor };
}

describe('CambiarContrasenaUseCase', () => {
  it('con la contraseña actual incorrecta lanza ValidacionError en el campo actual y no cambia nada', async () => {
    const deps = crearDependencias(crearUsuario(), false);
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
    );

    await expect(caso.ejecutar(USUARIO_ID, SID, 'mala', 'Nueva.Clave1')).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: [{ path: ['actual'], message: 'La contraseña actual no es correcta' }],
    });
    expect(deps.hasher.hashear).not.toHaveBeenCalled();
    expect(deps.sesiones.cerrarDemas).not.toHaveBeenCalled();
    expect(deps.usuarios.actualizarPasswordHash).not.toHaveBeenCalled();
    expect(deps.emisor.emitir).not.toHaveBeenCalled();
  });

  it('guarda el nuevo hash y cierra las demás sesiones, no la actual', async () => {
    const deps = crearDependencias(crearUsuario());
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
    );

    const resultado = await caso.ejecutar(USUARIO_ID, SID, 'Actual.123', 'Nueva.Clave1');

    expect(deps.usuarios.actualizarPasswordHash).toHaveBeenCalledWith(
      USUARIO_ID,
      'hash-nuevo',
      false,
    );
    expect(deps.sesiones.cerrarDemas).toHaveBeenCalledWith(USUARIO_ID, SID);
    expect(resultado.tokens.accessToken).toBe('access-2');
    expect(resultado.usuario.debeCambiarContrasena).toBe(false);
  });

  it('emite tokens nuevos sin el claim dc y reemplaza la sesión anterior (D2)', async () => {
    const deps = crearDependencias(crearUsuario());
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
    );

    await caso.ejecutar(USUARIO_ID, SID, 'Actual.123', 'Nueva.Clave1');

    expect(deps.emisor.emitir).toHaveBeenCalledWith(
      expect.objectContaining({ sub: USUARIO_ID, debeCambiarContrasena: false }),
    );
    expect(deps.sesiones.abrir).toHaveBeenCalledWith(USUARIO_ID, 'sid-2', 'jti-2');
    expect(deps.sesiones.cerrar).toHaveBeenCalledWith(USUARIO_ID, SID);
  });

  it('si no puede cerrar las demás sesiones no guarda el nuevo hash', async () => {
    const deps = crearDependencias(crearUsuario());
    jest
      .mocked(deps.sesiones.cerrarDemas)
      .mockRejectedValue(new ErrorDependenciaExterna('Redis no responde'));
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
    );

    await expect(
      caso.ejecutar(USUARIO_ID, SID, 'Actual.123', 'Nueva.Clave1'),
    ).rejects.toMatchObject({ codigo: 'DEPENDENCIA_EXTERNA' });
    expect(deps.usuarios.actualizarPasswordHash).not.toHaveBeenCalled();
  });

  it('con un usuario inexistente lanza NoEncontradoError', async () => {
    const deps = crearDependencias(null);
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
    );

    await expect(caso.ejecutar(USUARIO_ID, SID, 'x', 'Nueva.Clave1')).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.sesiones.cerrarDemas).not.toHaveBeenCalled();
  });

  it('rechaza contraseñas débiles del personal con 422 CONTRASENA_DEBIL (HU-52)', async () => {
    const deps = crearDependencias(crearUsuario());
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
    );

    await expect(
      caso.ejecutar(USUARIO_ID, SID, 'Actual.123', 'contrasena123456'),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'nuevaContrasena', motivo: 'CONTRASENA_DEBIL' },
    });
    expect(deps.usuarios.actualizarPasswordHash).not.toHaveBeenCalled();
  });

  it('encola aviso-cambio-contrasena tras cambiar la contraseña (HU-52)', async () => {
    const deps = crearDependencias(crearUsuario());
    const cola: ColaNotificacionesPort = { encolar: jest.fn().mockResolvedValue(undefined) };
    const caso = new CambiarContrasenaUseCase(
      deps.usuarios,
      deps.hasher,
      deps.sesiones,
      deps.emisor,
      cola,
    );

    await caso.ejecutar(USUARIO_ID, SID, 'Actual.123', 'K9#mP2$vL8qX!4');

    expect(cola.encolar).toHaveBeenCalledWith(
      expect.objectContaining({
        plantilla: 'aviso-cambio-contrasena',
        para: 'admin@oasis.com',
      }),
    );
  });
});
