import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { hashSha256 } from '../../domain/hash-sha256';
import { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { TokensRecuperacionPort } from '../ports/tokens-recuperacion.port';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import {
  MENSAJE_RECUPERACION_NEUTRO,
  SolicitarRecuperacionUseCase,
} from './solicitar-recuperacion.use-case';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';
const AHORA = new Date('2027-01-01T16:00:00.000Z');
const RELOJ: ClockPort = { ahora: () => AHORA };

function crearUsuario(activo = true): UsuarioCredenciales {
  return UsuarioCredenciales.reconstituir({
    id: USUARIO_ID,
    email: 'admin@oasis.com',
    passwordHash: 'hash',
    rol: 'ADMIN',
    activo,
    clienteId: null,
    nombre: 'Ana Admin',
  });
}

function crearDependencias(usuario: UsuarioCredenciales | null) {
  const usuarios: UsuarioAuthRepositoryPort = {
    buscarPorEmail: jest.fn().mockResolvedValue(usuario),
    buscarPorId: jest.fn(),
    actualizarPasswordHash: jest.fn(),
    actualizarPerfil: jest.fn(),
    registrarUltimoIngreso: jest.fn(),
  };
  const tokens: TokensRecuperacionPort = {
    crear: jest.fn().mockResolvedValue(undefined),
    buscarPorHash: jest.fn(),
    marcarUsado: jest.fn(),
  };
  const cola: ColaNotificacionesPort = {
    encolar: jest.fn().mockResolvedValue(undefined),
  };
  return { usuarios, tokens, cola };
}

describe('SolicitarRecuperacionUseCase (HU-31)', () => {
  it('devuelve el mismo mensaje neutro para un correo inexistente sin crear token ni encolar', async () => {
    const deps = crearDependencias(null);
    const caso = new SolicitarRecuperacionUseCase(deps.usuarios, deps.tokens, deps.cola, RELOJ);

    const res = await caso.ejecutar('no-existe@oasis.com');

    expect(res).toEqual({ mensaje: MENSAJE_RECUPERACION_NEUTRO });
    expect(deps.tokens.crear).not.toHaveBeenCalled();
    expect(deps.cola.encolar).not.toHaveBeenCalled();
  });

  it('para un usuario inactivo responde el mismo mensaje neutro sin crear token ni encolar', async () => {
    const deps = crearDependencias(crearUsuario(false));
    const caso = new SolicitarRecuperacionUseCase(deps.usuarios, deps.tokens, deps.cola, RELOJ);

    const res = await caso.ejecutar('admin@oasis.com');

    expect(res).toEqual({ mensaje: MENSAJE_RECUPERACION_NEUTRO });
    expect(deps.tokens.crear).not.toHaveBeenCalled();
    expect(deps.cola.encolar).not.toHaveBeenCalled();
  });

  it('para un usuario activo guarda solo el SHA-256 con expiración a 30 min y encola el correo', async () => {
    const deps = crearDependencias(crearUsuario(true));
    const caso = new SolicitarRecuperacionUseCase(deps.usuarios, deps.tokens, deps.cola, RELOJ);

    const res = await caso.ejecutar('  ADMIN@Oasis.com ');

    expect(res).toEqual({ mensaje: MENSAJE_RECUPERACION_NEUTRO });
    expect(deps.usuarios.buscarPorEmail).toHaveBeenCalledWith('admin@oasis.com');

    expect(deps.cola.encolar).toHaveBeenCalledTimes(1);
    const trabajo = jest.mocked(deps.cola.encolar).mock.calls[0]?.[0];
    expect(trabajo?.plantilla).toBe('recuperar-contrasena');
    if (!trabajo || trabajo.plantilla !== 'recuperar-contrasena') {
      throw new Error('Plantilla inesperada');
    }
    const tokenEnClaro = trabajo.datos.token;
    expect(tokenEnClaro.length).toBeGreaterThanOrEqual(40);
    expect(trabajo.datos.expiraEnMinutos).toBe(30);

    // El token en claro nunca se guarda: solo su SHA-256.
    const [usuarioIdGuardado, hashGuardado, expiraEn] = jest.mocked(deps.tokens.crear).mock
      .calls[0]!;
    expect(usuarioIdGuardado).toBe(USUARIO_ID);
    expect(hashGuardado).toBe(hashSha256(tokenEnClaro));
    expect(hashGuardado).not.toBe(tokenEnClaro);
    expect(expiraEn.getTime()).toBe(AHORA.getTime() + 30 * 60_000);
  });
});
