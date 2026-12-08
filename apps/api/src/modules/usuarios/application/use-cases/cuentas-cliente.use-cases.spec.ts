import type { CuentaClienteItem } from '@oasis/shared';

import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import type { RegistroAplicacion } from '../../../../shared-kernel/registro';
import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import type { HasherPort } from '../../../auth/application/ports/hasher.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import { Usuario } from '../../domain/usuario';
import type { GeneradorContrasenaPort } from '../ports/generador-contrasena.port';
import type { UsuariosRepositoryPort } from '../ports/usuarios.repository.port';
import {
  CorregirCorreoClienteUseCase,
  DesactivarCuentaClienteUseCase,
  ListarCuentasClienteUseCase,
  ReactivarCuentaClienteUseCase,
  RestablecerContrasenaClienteUseCase,
} from './cuentas-cliente.use-cases';

const CUENTA_ITEM: CuentaClienteItem = {
  id: 'u-cli-1',
  email: 'cliente@oasis.com',
  nombre: 'Ana Gómez',
  activo: true,
  debeCambiarContrasena: false,
  clienteId: 'cli-1',
  clienteNombre: 'Ana Gómez',
  clienteIdentificacion: '1710034065',
  clienteActivo: true,
  createdAt: '2026-10-01T00:00:00.000Z',
};

const USUARIO_CLIENTE = Usuario.reconstituir({
  id: 'u-cli-1',
  email: 'cliente@oasis.com',
  nombre: 'Ana Gómez',
  rol: 'CLIENTE',
  activo: true,
  clienteId: 'cli-1',
  debeCambiarContrasena: false,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
});

function crearRepoMock(): jest.Mocked<UsuariosRepositoryPort> {
  return {
    listar: jest.fn(),
    listarCuentasCliente: jest.fn(),
    crear: jest.fn(),
    crearCuentaCliente: jest.fn(),
    buscarPorId: jest.fn(),
    buscarCuentaClientePorId: jest.fn(),
    buscarPorClienteId: jest.fn(),
    existeCorreo: jest.fn(),
    actualizar: jest.fn(),
    cambiarActivo: jest.fn(),
    cambiarHash: jest.fn(),
    cambiarActivoDeCliente: jest.fn(),
    actualizarSiNoEsUltimoAdmin: jest.fn(),
  };
}

function crearSesionesMock(): jest.Mocked<AlmacenSesionesPort> {
  return {
    abrir: jest.fn(),
    tocar: jest.fn(),
    rotar: jest.fn(),
    cerrar: jest.fn(),
    cerrarDemas: jest.fn(),
    cerrarTodas: jest.fn().mockResolvedValue(undefined),
    listar: jest.fn(),
    existe: jest.fn(),
  };
}

function crearRegistroMock(): jest.Mocked<RegistroAplicacion> {
  return {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
}

describe('ListarCuentasClienteUseCase', () => {
  it('delega los filtros paginados al repositorio de cuentas de clientes', async () => {
    const repo = crearRepoMock();
    repo.listarCuentasCliente.mockResolvedValue({ items: [CUENTA_ITEM], total: 1 });
    const useCase = new ListarCuentasClienteUseCase(repo);

    const resultado = await useCase.ejecutar({ pagina: 1, porPagina: 20, q: 'ana', activo: true });

    expect(repo.listarCuentasCliente).toHaveBeenCalledWith({
      pagina: 1,
      porPagina: 20,
      q: 'ana',
      activo: true,
    });
    expect(resultado).toEqual({ items: [CUENTA_ITEM], total: 1 });
  });
});

describe('RestablecerContrasenaClienteUseCase', () => {
  it('genera contraseña temporal, actualiza hash con debeCambiarContrasena, cierra sesiones y encola correo', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(CUENTA_ITEM);
    const generador: jest.Mocked<GeneradorContrasenaPort> = {
      generar: jest.fn().mockReturnValue('Temp.Cliente1'),
    };
    const hasher: jest.Mocked<HasherPort> = {
      hashear: jest.fn().mockResolvedValue('hash-nuevo'),
      verificar: jest.fn(),
    };
    const sesiones = crearSesionesMock();
    const cola: jest.Mocked<ColaNotificacionesPort> = {
      encolar: jest.fn().mockResolvedValue(undefined),
    };
    const registro = crearRegistroMock();

    const useCase = new RestablecerContrasenaClienteUseCase(
      repo,
      generador,
      hasher,
      sesiones,
      cola,
      registro,
    );

    const resultado = await useCase.ejecutar('u-cli-1');

    expect(hasher.hashear).toHaveBeenCalledWith('Temp.Cliente1');
    expect(repo.cambiarHash).toHaveBeenCalledWith('u-cli-1', 'hash-nuevo', true);
    expect(sesiones.cerrarTodas).toHaveBeenCalledWith('u-cli-1');
    expect(cola.encolar).toHaveBeenCalledWith({
      plantilla: 'contrasena-restablecida',
      para: 'cliente@oasis.com',
      datos: {
        nombre: 'Ana Gómez',
        email: 'cliente@oasis.com',
        contrasenaTemporal: 'Temp.Cliente1',
      },
    });
    expect(resultado).toEqual({ contrasenaTemporal: 'Temp.Cliente1', correoEnviado: true });
  });

  it('responde correoEnviado: false sin revertir si falla el encolado', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(CUENTA_ITEM);
    const generador: jest.Mocked<GeneradorContrasenaPort> = {
      generar: jest.fn().mockReturnValue('Temp.Cliente1'),
    };
    const hasher: jest.Mocked<HasherPort> = {
      hashear: jest.fn().mockResolvedValue('hash-nuevo'),
      verificar: jest.fn(),
    };
    const sesiones = crearSesionesMock();
    const cola: jest.Mocked<ColaNotificacionesPort> = {
      encolar: jest.fn().mockRejectedValue(new Error('Redis down')),
    };
    const registro = crearRegistroMock();

    const useCase = new RestablecerContrasenaClienteUseCase(
      repo,
      generador,
      hasher,
      sesiones,
      cola,
      registro,
    );

    const resultado = await useCase.ejecutar('u-cli-1');

    expect(repo.cambiarHash).toHaveBeenCalledWith('u-cli-1', 'hash-nuevo', true);
    expect(sesiones.cerrarTodas).toHaveBeenCalledWith('u-cli-1');
    expect(registro.error).toHaveBeenCalled();
    expect(resultado).toEqual({ contrasenaTemporal: 'Temp.Cliente1', correoEnviado: false });
  });

  it('lanza 404 si el usuario no existe o no es CLIENTE', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(null);
    const useCase = new RestablecerContrasenaClienteUseCase(
      repo,
      { generar: jest.fn() },
      { hashear: jest.fn(), verificar: jest.fn() },
      crearSesionesMock(),
      { encolar: jest.fn() },
      crearRegistroMock(),
    );

    await expect(useCase.ejecutar('inexistente')).rejects.toBeInstanceOf(NoEncontradoError);
  });
});

describe('DesactivarCuentaClienteUseCase', () => {
  it('desactiva solo el usuario sin tocar cliente y cierra todas sus sesiones', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(CUENTA_ITEM);
    const desactivado = Usuario.reconstituir({
      id: USUARIO_CLIENTE.id,
      email: USUARIO_CLIENTE.email,
      nombre: USUARIO_CLIENTE.nombre,
      rol: 'CLIENTE',
      activo: false,
      clienteId: 'cli-1',
      createdAt: USUARIO_CLIENTE.createdAt,
      updatedAt: USUARIO_CLIENTE.updatedAt,
    });
    repo.cambiarActivo.mockResolvedValue(desactivado);
    const sesiones = crearSesionesMock();

    const useCase = new DesactivarCuentaClienteUseCase(repo, sesiones);
    const resultado = await useCase.ejecutar('u-cli-1');

    expect(repo.cambiarActivo).toHaveBeenCalledWith('u-cli-1', false);
    expect(repo.cambiarActivoDeCliente).not.toHaveBeenCalled();
    expect(sesiones.cerrarTodas).toHaveBeenCalledWith('u-cli-1');
    expect(resultado.activo).toBe(false);
  });

  it('lanza 404 si la cuenta cliente no existe', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(null);
    const useCase = new DesactivarCuentaClienteUseCase(repo, crearSesionesMock());

    await expect(useCase.ejecutar('u-cli-404')).rejects.toBeInstanceOf(NoEncontradoError);
  });
});

describe('ReactivarCuentaClienteUseCase', () => {
  it('reactiva la cuenta si el cliente asociado está activo', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue({ ...CUENTA_ITEM, activo: false });
    repo.cambiarActivo.mockResolvedValue(USUARIO_CLIENTE);

    const useCase = new ReactivarCuentaClienteUseCase(repo);
    const resultado = await useCase.ejecutar('u-cli-1');

    expect(repo.cambiarActivo).toHaveBeenCalledWith('u-cli-1', true);
    expect(resultado.activo).toBe(true);
  });

  it('lanza 422 CLIENTE_INACTIVO si el cliente asociado está inactivo', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue({
      ...CUENTA_ITEM,
      activo: false,
      clienteActivo: false,
    });

    const useCase = new ReactivarCuentaClienteUseCase(repo);

    await expect(useCase.ejecutar('u-cli-1')).rejects.toThrow(ReglaNegocioError);
    await expect(useCase.ejecutar('u-cli-1')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'clienteId', motivo: 'CLIENTE_INACTIVO' },
    });
    expect(repo.cambiarActivo).not.toHaveBeenCalled();
  });

  it('lanza 404 si la cuenta cliente no existe', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(null);
    const useCase = new ReactivarCuentaClienteUseCase(repo);

    await expect(useCase.ejecutar('u-cli-404')).rejects.toBeInstanceOf(NoEncontradoError);
  });
});

describe('CorregirCorreoClienteUseCase', () => {
  it('valida unicidad, actualiza el correo de la cuenta cliente y cierra sesiones', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(CUENTA_ITEM);
    repo.existeCorreo.mockResolvedValue(false);
    const actualizado = Usuario.reconstituir({
      id: USUARIO_CLIENTE.id,
      email: 'nuevo.cliente@oasis.com',
      nombre: USUARIO_CLIENTE.nombre,
      rol: 'CLIENTE',
      activo: true,
      clienteId: 'cli-1',
      createdAt: USUARIO_CLIENTE.createdAt,
      updatedAt: USUARIO_CLIENTE.updatedAt,
    });
    repo.actualizar.mockResolvedValue(actualizado);
    const sesiones = crearSesionesMock();

    const useCase = new CorregirCorreoClienteUseCase(repo, sesiones);
    const resultado = await useCase.ejecutar('u-cli-1', 'nuevo.cliente@oasis.com');

    expect(repo.existeCorreo).toHaveBeenCalledWith('nuevo.cliente@oasis.com');
    expect(repo.actualizar).toHaveBeenCalledWith('u-cli-1', { email: 'nuevo.cliente@oasis.com' });
    expect(sesiones.cerrarTodas).toHaveBeenCalledWith('u-cli-1');
    expect(resultado.email).toBe('nuevo.cliente@oasis.com');
  });

  it('rechaza con 409 EMAIL_DUPLICADO si el correo ya existe', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(CUENTA_ITEM);
    repo.existeCorreo.mockResolvedValue(true);
    const sesiones = crearSesionesMock();

    const useCase = new CorregirCorreoClienteUseCase(repo, sesiones);

    await expect(useCase.ejecutar('u-cli-1', 'ocupado@oasis.com')).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'email', motivo: 'EMAIL_DUPLICADO' },
    });
    expect(repo.actualizar).not.toHaveBeenCalled();
    expect(sesiones.cerrarTodas).not.toHaveBeenCalled();
  });

  it('lanza 404 si la cuenta cliente no existe', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(null);
    const useCase = new CorregirCorreoClienteUseCase(repo, crearSesionesMock());

    await expect(useCase.ejecutar('u-cli-404', 'nuevo@oasis.com')).rejects.toBeInstanceOf(
      NoEncontradoError,
    );
  });

  it('si el correo no cambia no cierra sesiones', async () => {
    const repo = crearRepoMock();
    repo.buscarCuentaClientePorId.mockResolvedValue(CUENTA_ITEM);
    repo.actualizar.mockResolvedValue(USUARIO_CLIENTE);
    const sesiones = crearSesionesMock();

    const useCase = new CorregirCorreoClienteUseCase(repo, sesiones);
    await useCase.ejecutar('u-cli-1', 'cliente@oasis.com');

    expect(repo.existeCorreo).not.toHaveBeenCalled();
    expect(sesiones.cerrarTodas).not.toHaveBeenCalled();
  });
});
