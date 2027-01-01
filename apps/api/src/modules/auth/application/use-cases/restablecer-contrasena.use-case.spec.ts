import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { hashSha256 } from '../../domain/hash-sha256';
import { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { HasherPort } from '../ports/hasher.port';
import type {
  RegistroTokenRecuperacion,
  TokensRecuperacionPort,
} from '../ports/tokens-recuperacion.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { RestablecerContrasenaUseCase } from './restablecer-contrasena.use-case';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';
const TOKEN_CLARO = 'token-aleatorio-de-recuperacion-32-bytes';
const AHORA = new Date('2027-01-01T16:10:00.000Z');
const RELOJ: ClockPort = { ahora: () => AHORA };
const CLAVE_FUERTE = 'K9#mP2$vL8qX!4';

function crearUsuario(
  parcial?: Partial<{ rol: 'ADMIN' | 'OPERADOR' | 'CLIENTE'; activo: boolean }>,
) {
  return UsuarioCredenciales.reconstituir({
    id: USUARIO_ID,
    email: 'admin@oasis.com',
    passwordHash: 'hash-anterior',
    rol: parcial?.rol ?? 'ADMIN',
    activo: parcial?.activo ?? true,
    clienteId: null,
    nombre: 'Ana Admin',
    debeCambiarContrasena: true,
  });
}

function crearRegistro(parcial?: Partial<RegistroTokenRecuperacion>): RegistroTokenRecuperacion {
  return {
    id: 'tok-id-1',
    usuarioId: USUARIO_ID,
    expiraEn: new Date('2027-01-01T16:30:00.000Z'),
    usadoEn: null,
    ...parcial,
  };
}

function crearDependencias(
  registro: RegistroTokenRecuperacion | null = crearRegistro(),
  usuario: UsuarioCredenciales | null = crearUsuario(),
) {
  const usuarios: UsuarioAuthRepositoryPort = {
    buscarPorEmail: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(usuario),
    actualizarPasswordHash: jest.fn().mockResolvedValue(undefined),
    actualizarPerfil: jest.fn(),
    registrarUltimoIngreso: jest.fn(),
  };
  const tokens: TokensRecuperacionPort = {
    crear: jest.fn(),
    buscarPorHash: jest.fn().mockResolvedValue(registro),
    marcarUsado: jest.fn().mockResolvedValue(true),
  };
  const hasher: HasherPort = {
    hashear: jest.fn().mockResolvedValue('hash-nuevo'),
    verificar: jest.fn(),
  };
  const sesiones: AlmacenSesionesPort = {
    abrir: jest.fn(),
    rotar: jest.fn(),
    tocar: jest.fn(),
    cerrar: jest.fn(),
    cerrarDemas: jest.fn(),
    cerrarTodas: jest.fn().mockResolvedValue(undefined),
    listar: jest.fn(),
    existe: jest.fn(),
  };
  const cola: ColaNotificacionesPort = {
    encolar: jest.fn().mockResolvedValue(undefined),
  };
  const auditoria = {
    ejecutar: jest.fn().mockResolvedValue(undefined),
  } as unknown as RegistrarAccionUseCase;
  return { usuarios, tokens, hasher, sesiones, cola, auditoria };
}

describe('RestablecerContrasenaUseCase (HU-31 y HU-52)', () => {
  it('restablece contraseña, marca token usado, limpia debeCambiarContrasena, cierra sesiones, audita y envía aviso', async () => {
    const deps = crearDependencias();
    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      deps.tokens,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      RELOJ,
    );

    await caso.ejecutar(TOKEN_CLARO, CLAVE_FUERTE, '192.0.2.10');

    expect(deps.tokens.buscarPorHash).toHaveBeenCalledWith(hashSha256(TOKEN_CLARO));
    expect(deps.tokens.marcarUsado).toHaveBeenCalledWith('tok-id-1', AHORA);
    expect(deps.usuarios.actualizarPasswordHash).toHaveBeenCalledWith(
      USUARIO_ID,
      'hash-nuevo',
      false,
    );
    expect(deps.sesiones.cerrarTodas).toHaveBeenCalledWith(USUARIO_ID);
    expect(deps.auditoria.ejecutar).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: USUARIO_ID,
        accion: 'RESTABLECER',
        entidad: 'Usuario',
        entidadId: USUARIO_ID,
      }),
    );
    expect(deps.cola.encolar).toHaveBeenCalledWith(
      expect.objectContaining({
        plantilla: 'aviso-cambio-contrasena',
        para: 'admin@oasis.com',
      }),
    );
  });

  it('rechaza con 400 TOKEN_INVALIDO si el token ya fue usado', async () => {
    const deps = crearDependencias(
      crearRegistro({ usadoEn: new Date('2027-01-01T16:05:00.000Z') }),
    );
    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      deps.tokens,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      RELOJ,
    );

    await expect(caso.ejecutar(TOKEN_CLARO, CLAVE_FUERTE)).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: { motivo: 'TOKEN_INVALIDO' },
    });
    expect(deps.usuarios.actualizarPasswordHash).not.toHaveBeenCalled();
  });

  it('rechaza con 400 TOKEN_INVALIDO si el token venció (+31 min)', async () => {
    const relojVencido: ClockPort = { ahora: () => new Date('2027-01-01T16:31:00.000Z') };
    const deps = crearDependencias(crearRegistro());
    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      deps.tokens,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      relojVencido,
    );

    await expect(caso.ejecutar(TOKEN_CLARO, CLAVE_FUERTE)).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: { motivo: 'TOKEN_INVALIDO' },
    });
  });

  it('rechaza con 400 TOKEN_INVALIDO si el usuario está inactivo', async () => {
    const deps = crearDependencias(crearRegistro(), crearUsuario({ activo: false }));
    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      deps.tokens,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      RELOJ,
    );

    await expect(caso.ejecutar(TOKEN_CLARO, CLAVE_FUERTE)).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: { motivo: 'TOKEN_INVALIDO' },
    });
  });

  it('con dos solicitudes, solo el último token sirve (el anterior quedó marcado usado)', async () => {
    const almacen = new Map<string, RegistroTokenRecuperacion>();
    const tokensEnMemoria: TokensRecuperacionPort = {
      async crear(usuarioId, tokenHash, expiraEn, ahora = new Date()) {
        for (const r of almacen.values()) {
          if (r.usuarioId === usuarioId && r.usadoEn === null) {
            r.usadoEn = ahora;
          }
        }
        almacen.set(tokenHash, {
          id: `tok-${almacen.size + 1}`,
          usuarioId,
          expiraEn,
          usadoEn: null,
        });
      },
      async buscarPorHash(tokenHash) {
        return almacen.get(tokenHash) ?? null;
      },
      async marcarUsado(id, usadoEn) {
        for (const r of almacen.values()) {
          if (r.id === id && r.usadoEn === null) {
            r.usadoEn = usadoEn;
            return true;
          }
        }
        return false;
      },
    };

    const deps = crearDependencias();
    const expira = new Date('2027-01-01T16:30:00.000Z');
    await tokensEnMemoria.crear(USUARIO_ID, hashSha256('token-primero'), expira, AHORA);
    await tokensEnMemoria.crear(USUARIO_ID, hashSha256('token-segundo'), expira, AHORA);

    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      tokensEnMemoria,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      RELOJ,
    );

    await expect(caso.ejecutar('token-primero', CLAVE_FUERTE)).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: { motivo: 'TOKEN_INVALIDO' },
    });
    await expect(caso.ejecutar('token-segundo', CLAVE_FUERTE)).resolves.toMatchObject({
      mensaje: expect.any(String),
    });
  });

  it('rechaza con 422 CONTRASENA_DEBIL para personal sin consumir el token', async () => {
    const deps = crearDependencias(crearRegistro(), crearUsuario({ rol: 'OPERADOR' }));
    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      deps.tokens,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      RELOJ,
    );

    await expect(caso.ejecutar(TOKEN_CLARO, 'contrasena123456')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'nuevaContrasena', motivo: 'CONTRASENA_DEBIL' },
    });
    expect(deps.tokens.marcarUsado).not.toHaveBeenCalled();
  });

  it('no aplica zxcvbn-ts a cuentas CLIENTE', async () => {
    const deps = crearDependencias(crearRegistro(), crearUsuario({ rol: 'CLIENTE' }));
    const caso = new RestablecerContrasenaUseCase(
      deps.usuarios,
      deps.tokens,
      deps.hasher,
      deps.sesiones,
      deps.cola,
      deps.auditoria,
      RELOJ,
    );

    await expect(caso.ejecutar(TOKEN_CLARO, 'contrasena123456')).resolves.toMatchObject({
      mensaje: expect.any(String),
    });
  });
});
