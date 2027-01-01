import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { hashSha256 } from '../../domain/hash-sha256';
import { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { AlmacenDesafiosTotpPort } from '../ports/almacen-desafios-totp.port';
import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import type { EmisorTokensPort } from '../ports/emisor-tokens.port';
import type { HasherPort } from '../ports/hasher.port';
import type { ServicioTotpPort } from '../ports/servicio-totp.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import {
  ConfirmarTotpUseCase,
  DesactivarTotpUseCase,
  IniciarTotpUseCase,
  RegenerarCodigosTotpUseCase,
  VerificarTotpLoginUseCase,
} from './totp.use-cases';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';
const AHORA = new Date('2027-01-01T16:45:00.000Z');
const RELOJ: ClockPort = { ahora: () => AHORA };

function crearAdmin(parcial?: Partial<Parameters<typeof UsuarioCredenciales.reconstituir>[0]>) {
  return UsuarioCredenciales.reconstituir({
    id: USUARIO_ID,
    email: 'admin@oasis.com',
    passwordHash: 'hash-clave',
    rol: 'ADMIN',
    activo: true,
    clienteId: null,
    nombre: 'Ana Admin',
    totpActivo: false,
    totpSecreto: 'SECRETOBASE32',
    totpCodigosRecuperacion: [],
    ...parcial,
  });
}

function crearDependencias(usuario: UsuarioCredenciales | null = crearAdmin()) {
  const usuarios: UsuarioAuthRepositoryPort = {
    buscarPorEmail: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(usuario),
    actualizarPasswordHash: jest.fn(),
    actualizarPerfil: jest.fn(),
    registrarUltimoIngreso: jest.fn().mockResolvedValue(undefined),
    guardarSecretoTotpPendiente: jest.fn().mockResolvedValue(undefined),
    activarTotp: jest.fn().mockResolvedValue(undefined),
    desactivarTotp: jest.fn().mockResolvedValue(undefined),
    actualizarCodigosRecuperacionTotp: jest.fn().mockResolvedValue(undefined),
  };
  const totp: ServicioTotpPort = {
    generarSecreto: jest.fn().mockReturnValue('NUEVOSECRETO32'),
    generarUri: jest
      .fn()
      .mockReturnValue('otpauth://totp/Oasis%20Seguros:admin%40oasis.com?secret=NUEVOSECRETO32'),
    verificarCodigo: jest.fn().mockReturnValue(true),
    generarCodigosRecuperacion: jest
      .fn()
      .mockReturnValue([
        'AAAA-1111',
        'BBBB-2222',
        'CCCC-3333',
        'DDDD-4444',
        'EEEE-5555',
        'FFFF-6666',
        'GGGG-7777',
        'HHHH-8888',
      ]),
  };
  const hasher: HasherPort = {
    hashear: jest.fn().mockImplementation((v: string) => Promise.resolve(`argon2:${v}`)),
    verificar: jest
      .fn()
      .mockImplementation((hash: string, plano: string) =>
        Promise.resolve(
          hash === 'hash-clave' ? plano === 'ClaveActual.123' : hash === `argon2:${plano}`,
        ),
      ),
  };
  const desafios: AlmacenDesafiosTotpPort = {
    guardar: jest.fn().mockResolvedValue(undefined),
    obtenerUsuarioId: jest.fn().mockResolvedValue(USUARIO_ID),
    eliminar: jest.fn().mockResolvedValue(undefined),
  };
  const emisor: EmisorTokensPort = {
    emitir: jest.fn().mockResolvedValue({
      accessToken: 'access-totp',
      refreshToken: 'refresh-totp',
      refreshJti: 'jti-totp',
      familia: { sid: 'sid-totp', expiraEn: 1_800_000_000 },
    }),
    verificarRefresh: jest.fn(),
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
  const cola: ColaNotificacionesPort = {
    encolar: jest.fn().mockResolvedValue(undefined),
  };
  return { usuarios, totp, hasher, desafios, emisor, sesiones, cola };
}

describe('Flujo TOTP para ADMIN (HU-52)', () => {
  it('IniciarTotpUseCase genera secreto, lo guarda pendiente y devuelve otpauthUrl', async () => {
    const deps = crearDependencias();
    const caso = new IniciarTotpUseCase(deps.usuarios, deps.totp);

    const res = await caso.ejecutar(USUARIO_ID);

    expect(res.secreto).toBe('NUEVOSECRETO32');
    expect(res.otpauthUrl).toContain('otpauth://totp/');
    expect(deps.usuarios.guardarSecretoTotpPendiente).toHaveBeenCalledWith(
      USUARIO_ID,
      'NUEVOSECRETO32',
    );
  });

  it('ConfirmarTotpUseCase activa TOTP, guarda 8 hashes argon2 y encola aviso ACTIVADO', async () => {
    const deps = crearDependencias();
    const caso = new ConfirmarTotpUseCase(deps.usuarios, deps.totp, deps.hasher, deps.cola, RELOJ);

    const res = await caso.ejecutar(USUARIO_ID, '123456');

    expect(res.codigosRecuperacion).toHaveLength(8);
    expect(deps.usuarios.activarTotp).toHaveBeenCalledWith(
      USUARIO_ID,
      expect.arrayContaining(['argon2:AAAA-1111', 'argon2:HHHH-8888']),
    );
    expect(deps.cola.encolar).toHaveBeenCalledWith(
      expect.objectContaining({
        plantilla: 'aviso-cambio-totp',
        para: 'admin@oasis.com',
        datos: expect.objectContaining({ accion: 'ACTIVADO' }),
      }),
    );
  });

  it('ConfirmarTotpUseCase rechaza código inválido con 400 CODIGO_TOTP_INVALIDO', async () => {
    const deps = crearDependencias();
    jest.mocked(deps.totp.verificarCodigo).mockReturnValue(false);
    const caso = new ConfirmarTotpUseCase(deps.usuarios, deps.totp, deps.hasher, deps.cola, RELOJ);

    await expect(caso.ejecutar(USUARIO_ID, '000000')).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: { motivo: 'CODIGO_TOTP_INVALIDO' },
    });
    expect(deps.usuarios.activarTotp).not.toHaveBeenCalled();
  });

  it('DesactivarTotpUseCase valida contraseña y código de recuperación, desactiva y encola aviso', async () => {
    const deps = crearDependencias(
      crearAdmin({ totpActivo: true, totpCodigosRecuperacion: ['argon2:AAAA-1111'] }),
    );
    jest.mocked(deps.totp.verificarCodigo).mockReturnValue(false);
    const caso = new DesactivarTotpUseCase(deps.usuarios, deps.totp, deps.hasher, deps.cola, RELOJ);

    await caso.ejecutar(USUARIO_ID, 'ClaveActual.123', 'aaaa-1111');

    expect(deps.usuarios.desactivarTotp).toHaveBeenCalledWith(USUARIO_ID);
    expect(deps.cola.encolar).toHaveBeenCalledWith(
      expect.objectContaining({
        plantilla: 'aviso-cambio-totp',
        datos: expect.objectContaining({ accion: 'DESACTIVADO' }),
      }),
    );
  });

  it('RegenerarCodigosTotpUseCase reemplaza los 8 códigos y encola aviso CODIGOS_REGENERADOS', async () => {
    const deps = crearDependencias(crearAdmin({ totpActivo: true }));
    const caso = new RegenerarCodigosTotpUseCase(
      deps.usuarios,
      deps.totp,
      deps.hasher,
      deps.cola,
      RELOJ,
    );

    const res = await caso.ejecutar(USUARIO_ID, 'ClaveActual.123', '654321');

    expect(res.codigosRecuperacion).toHaveLength(8);
    expect(deps.usuarios.actualizarCodigosRecuperacionTotp).toHaveBeenCalledWith(
      USUARIO_ID,
      expect.arrayContaining(['argon2:AAAA-1111']),
    );
    expect(deps.cola.encolar).toHaveBeenCalledWith(
      expect.objectContaining({
        plantilla: 'aviso-cambio-totp',
        datos: expect.objectContaining({ accion: 'CODIGOS_REGENERADOS' }),
      }),
    );
  });

  it('VerificarTotpLoginUseCase completa el login con código TOTP válido y borra el desafío', async () => {
    const deps = crearDependencias(crearAdmin({ totpActivo: true }));
    const caso = new VerificarTotpLoginUseCase(
      deps.usuarios,
      deps.desafios,
      deps.totp,
      deps.hasher,
      deps.emisor,
      deps.sesiones,
      RELOJ,
    );

    const res = await caso.ejecutar('desafio-aleatorio', '123456');

    expect(deps.desafios.obtenerUsuarioId).toHaveBeenCalledWith(hashSha256('desafio-aleatorio'));
    expect(deps.desafios.eliminar).toHaveBeenCalledWith(hashSha256('desafio-aleatorio'));
    expect(deps.sesiones.abrir).toHaveBeenCalledWith(USUARIO_ID, 'sid-totp', 'jti-totp');
    expect(deps.usuarios.registrarUltimoIngreso).toHaveBeenCalledWith(USUARIO_ID, AHORA);
    expect(res.tokens.accessToken).toBe('access-totp');
  });

  it('VerificarTotpLoginUseCase rechaza desafío inexistente o expirado con 401 DESAFIO_TOTP_INVALIDO', async () => {
    const deps = crearDependencias(crearAdmin({ totpActivo: true }));
    jest.mocked(deps.desafios.obtenerUsuarioId).mockResolvedValue(null);
    const caso = new VerificarTotpLoginUseCase(
      deps.usuarios,
      deps.desafios,
      deps.totp,
      deps.hasher,
      deps.emisor,
      deps.sesiones,
      RELOJ,
    );

    await expect(caso.ejecutar('desafio-malo', '123456')).rejects.toMatchObject({
      codigo: 'NO_AUTORIZADO',
      detalles: { motivo: 'DESAFIO_TOTP_INVALIDO' },
    });
  });

  it('VerificarTotpLoginUseCase rechaza código inválido con 401 CODIGO_TOTP_INVALIDO sin borrar el desafío', async () => {
    const deps = crearDependencias(
      crearAdmin({ totpActivo: true, totpCodigosRecuperacion: ['argon2:AAAA-1111'] }),
    );
    jest.mocked(deps.totp.verificarCodigo).mockReturnValue(false);
    const caso = new VerificarTotpLoginUseCase(
      deps.usuarios,
      deps.desafios,
      deps.totp,
      deps.hasher,
      deps.emisor,
      deps.sesiones,
      RELOJ,
    );

    await expect(caso.ejecutar('desafio-ok', '999999')).rejects.toMatchObject({
      codigo: 'NO_AUTORIZADO',
      detalles: { motivo: 'CODIGO_TOTP_INVALIDO' },
    });
    expect(deps.sesiones.abrir).not.toHaveBeenCalled();
  });

  it('VerificarTotpLoginUseCase acepta código de recuperación de un solo uso y lo elimina del array', async () => {
    const deps = crearDependencias(
      crearAdmin({
        totpActivo: true,
        totpCodigosRecuperacion: ['argon2:AAAA-1111', 'argon2:BBBB-2222'],
      }),
    );
    jest.mocked(deps.totp.verificarCodigo).mockReturnValue(false);
    const caso = new VerificarTotpLoginUseCase(
      deps.usuarios,
      deps.desafios,
      deps.totp,
      deps.hasher,
      deps.emisor,
      deps.sesiones,
      RELOJ,
    );

    const res = await caso.ejecutar('desafio-ok', 'aaaa-1111');

    expect(res.tokens.accessToken).toBe('access-totp');
    expect(deps.usuarios.actualizarCodigosRecuperacionTotp).toHaveBeenCalledWith(USUARIO_ID, [
      'argon2:BBBB-2222',
    ]);
    expect(deps.desafios.eliminar).toHaveBeenCalledWith(hashSha256('desafio-ok'));
  });
});
