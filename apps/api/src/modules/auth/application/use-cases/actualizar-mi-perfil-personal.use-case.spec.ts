import { UsuarioCredenciales } from '../../domain/usuario-credenciales';
import type { UsuarioAuthRepositoryPort } from '../ports/usuario-auth.repository.port';
import { ActualizarMiPerfilPersonalUseCase } from './actualizar-mi-perfil-personal.use-case';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';

function crearUsuario(
  parcial: Partial<Parameters<typeof UsuarioCredenciales.reconstituir>[0]> = {},
) {
  return UsuarioCredenciales.reconstituir({
    id: USUARIO_ID,
    email: 'operador@oasis.com',
    passwordHash: 'hash',
    rol: 'OPERADOR',
    activo: true,
    clienteId: null,
    nombre: 'Operador Actualizado',
    cargo: 'Ejecutivo Senior',
    ...parcial,
  });
}

describe('ActualizarMiPerfilPersonalUseCase', () => {
  it('actualiza nombre y cargo propios y devuelve el perfil actualizado', async () => {
    const actualizado = crearUsuario();
    const usuarios: UsuarioAuthRepositoryPort = {
      buscarPorEmail: jest.fn(),
      buscarPorId: jest.fn().mockResolvedValue(actualizado),
      actualizarPasswordHash: jest.fn(),
      actualizarPerfil: jest.fn().mockResolvedValue(actualizado),
      registrarUltimoIngreso: jest.fn(),
    };
    const caso = new ActualizarMiPerfilPersonalUseCase(usuarios);

    const resultado = await caso.ejecutar(USUARIO_ID, {
      nombre: 'Operador Actualizado',
      cargo: 'Ejecutivo Senior',
    });

    expect(usuarios.actualizarPerfil).toHaveBeenCalledWith(USUARIO_ID, {
      nombre: 'Operador Actualizado',
      cargo: 'Ejecutivo Senior',
    });
    expect(resultado).toMatchObject({
      id: USUARIO_ID,
      nombre: 'Operador Actualizado',
      cargo: 'Ejecutivo Senior',
    });
  });

  it('normaliza cargo vacío a null', async () => {
    const actualizado = crearUsuario({ cargo: null });
    const usuarios: UsuarioAuthRepositoryPort = {
      buscarPorEmail: jest.fn(),
      buscarPorId: jest.fn().mockResolvedValue(actualizado),
      actualizarPasswordHash: jest.fn(),
      actualizarPerfil: jest.fn().mockResolvedValue(actualizado),
      registrarUltimoIngreso: jest.fn(),
    };
    const caso = new ActualizarMiPerfilPersonalUseCase(usuarios);

    const resultado = await caso.ejecutar(USUARIO_ID, { nombre: 'Operador', cargo: '   ' });

    expect(usuarios.actualizarPerfil).toHaveBeenCalledWith(USUARIO_ID, {
      nombre: 'Operador',
      cargo: null,
    });
    expect(resultado.cargo).toBeNull();
  });

  it('lanza 404 si el usuario no existe', async () => {
    const usuarios: UsuarioAuthRepositoryPort = {
      buscarPorEmail: jest.fn(),
      buscarPorId: jest.fn().mockResolvedValue(null),
      actualizarPasswordHash: jest.fn(),
      actualizarPerfil: jest.fn(),
      registrarUltimoIngreso: jest.fn(),
    };
    const caso = new ActualizarMiPerfilPersonalUseCase(usuarios);

    await expect(caso.ejecutar(USUARIO_ID, { nombre: 'Operador' })).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });
});
