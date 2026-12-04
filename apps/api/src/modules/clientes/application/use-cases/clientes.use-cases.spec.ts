import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import type { UsuariosRepositoryPort } from '../../../usuarios/application/ports/usuarios.repository.port';
import { Usuario } from '../../../usuarios/domain/usuario';
import { Cliente } from '../../domain/cliente';
import type { ClientesRepositoryPort } from '../ports/clientes.repository.port';
import {
  ActualizarClienteUseCase,
  CrearClienteUseCase,
  CambiarActivoClienteUseCase,
  ObtenerClienteUseCase,
} from './clientes.use-cases';

const CLIENTE_ID = '33333333-3333-3333-3333-333333333333';
const USUARIO_ID = '44444444-4444-4444-4444-444444444444';

function crearCliente(parcial: Partial<Parameters<typeof Cliente.reconstituir>[0]> = {}) {
  return Cliente.reconstituir({
    id: CLIENTE_ID,
    tipoIdentificacion: 'CEDULA',
    identificacion: '1710034065',
    nombres: 'Ana',
    apellidos: 'Pérez',
    razonSocial: null,
    email: 'ana@example.com',
    telefono: null,
    activo: true,
    tienePolizas: false,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    ...parcial,
  });
}

function crearDobles(
  cliente: Cliente | null = crearCliente(),
  usuarioId: string | null = USUARIO_ID,
) {
  const clientes: ClientesRepositoryPort = {
    crear: jest.fn().mockResolvedValue(cliente),
    listar: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(cliente),
    actualizar: jest.fn().mockResolvedValue(cliente),
    existeIdentificacion: jest.fn().mockResolvedValue(false),
  };
  const usuarios = {
    cambiarActivoDeCliente: jest.fn().mockResolvedValue(usuarioId),
    buscarPorClienteId: jest.fn().mockResolvedValue(null),
  };
  const sesiones = { cerrarTodas: jest.fn() };
  return { clientes, usuarios, sesiones };
}

function usuarioDeCuenta(parcial: Partial<Parameters<typeof Usuario.reconstituir>[0]> = {}) {
  return Usuario.reconstituir({
    id: USUARIO_ID,
    email: 'ana@example.com',
    nombre: 'Ana Pérez',
    rol: 'CLIENTE',
    activo: true,
    clienteId: CLIENTE_ID,
    debeCambiarContrasena: false,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    ...parcial,
  });
}

function cambiarActivo(deps: ReturnType<typeof crearDobles>) {
  return new CambiarActivoClienteUseCase(
    deps.clientes,
    deps.usuarios as unknown as UsuariosRepositoryPort,
    deps.sesiones as unknown as AlmacenSesionesPort,
  );
}

describe('CrearClienteUseCase', () => {
  it('rechaza una identificación duplicada con 409 en el campo identificacion', async () => {
    const deps = crearDobles();
    jest.mocked(deps.clientes.existeIdentificacion).mockResolvedValue(true);
    const caso = new CrearClienteUseCase(deps.clientes);

    await expect(
      caso.ejecutar({
        tipoIdentificacion: 'CEDULA',
        identificacion: '1710034065',
        nombres: 'Ana',
        apellidos: 'Pérez',
        email: 'ana@example.com',
      }),
    ).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'identificacion', motivo: 'IDENTIFICACION_DUPLICADA' },
    });
    expect(deps.clientes.crear).not.toHaveBeenCalled();
  });
});

describe('ActualizarClienteUseCase', () => {
  it('rechaza cambiar el tipo a RUC si la identificación guardada es una cédula', async () => {
    const deps = crearDobles();
    const caso = new ActualizarClienteUseCase(deps.clientes);

    await expect(caso.ejecutar(CLIENTE_ID, { tipoIdentificacion: 'RUC' })).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: [{ path: ['identificacion'] }],
    });
    expect(deps.clientes.actualizar).not.toHaveBeenCalled();
  });

  it('valida la combinación resultante y guarda la identificación normalizada', async () => {
    const deps = crearDobles(
      crearCliente({ tipoIdentificacion: 'PASAPORTE', identificacion: 'ab123' }),
    );
    const caso = new ActualizarClienteUseCase(deps.clientes);

    await caso.ejecutar(CLIENTE_ID, { identificacion: ' cd456 ' });

    expect(deps.clientes.actualizar).toHaveBeenCalledWith(CLIENTE_ID, {
      tipoIdentificacion: 'PASAPORTE',
      identificacion: 'CD456',
    });
  });

  it('con pólizas rechaza cambiar la identificación con 422 (D5)', async () => {
    const deps = crearDobles(
      crearCliente({
        tipoIdentificacion: 'PASAPORTE',
        identificacion: 'AB123',
        tienePolizas: true,
      }),
    );
    const caso = new ActualizarClienteUseCase(deps.clientes);

    await expect(caso.ejecutar(CLIENTE_ID, { identificacion: 'CD456' })).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'identificacion', motivo: 'IDENTIFICACION_CON_POLIZAS' },
    });
    expect(deps.clientes.actualizar).not.toHaveBeenCalled();
    expect(deps.clientes.existeIdentificacion).not.toHaveBeenCalled();
  });

  it('con pólizas acepta reenviar el mismo valor normalizado (D5)', async () => {
    const deps = crearDobles(
      crearCliente({
        tipoIdentificacion: 'PASAPORTE',
        identificacion: 'AB123',
        tienePolizas: true,
      }),
    );
    const caso = new ActualizarClienteUseCase(deps.clientes);

    await caso.ejecutar(CLIENTE_ID, { identificacion: ' ab123 ' });

    expect(deps.clientes.actualizar).toHaveBeenCalledWith(CLIENTE_ID, {
      tipoIdentificacion: 'PASAPORTE',
      identificacion: 'AB123',
    });
  });

  it('sin pólizas permite cambiar la identificación (D5)', async () => {
    const deps = crearDobles(
      crearCliente({ tipoIdentificacion: 'PASAPORTE', identificacion: 'AB123' }),
    );
    const caso = new ActualizarClienteUseCase(deps.clientes);

    await caso.ejecutar(CLIENTE_ID, { identificacion: 'CD456' });

    expect(deps.clientes.actualizar).toHaveBeenCalledWith(CLIENTE_ID, {
      tipoIdentificacion: 'PASAPORTE',
      identificacion: 'CD456',
    });
  });

  it('edita los datos de contacto de un cliente inactivo (D5)', async () => {
    const deps = crearDobles(crearCliente({ activo: false }));
    const caso = new ActualizarClienteUseCase(deps.clientes);

    await caso.ejecutar(CLIENTE_ID, { telefono: '0991234567' });

    expect(deps.clientes.actualizar).toHaveBeenCalledWith(CLIENTE_ID, {
      telefono: '0991234567',
    });
  });
});

describe('ObtenerClienteUseCase: ficha con su cuenta (D7)', () => {
  it('suma la cuenta activa del cliente', async () => {
    const deps = crearDobles();
    jest
      .mocked(deps.usuarios.buscarPorClienteId)
      .mockResolvedValue(usuarioDeCuenta({ debeCambiarContrasena: false }));

    const detalle = await new ObtenerClienteUseCase(
      deps.clientes,
      deps.usuarios as unknown as UsuariosRepositoryPort,
    ).ejecutar(CLIENTE_ID);

    expect(detalle.cliente.id).toBe(CLIENTE_ID);
    expect(detalle.cuenta).toEqual({ estado: 'ACTIVA', email: 'ana@example.com' });
  });

  it('una cuenta con la contraseña temporal pendiente queda en PENDIENTE_PRIMER_INGRESO', async () => {
    const deps = crearDobles();
    jest
      .mocked(deps.usuarios.buscarPorClienteId)
      .mockResolvedValue(usuarioDeCuenta({ debeCambiarContrasena: true }));

    const detalle = await new ObtenerClienteUseCase(
      deps.clientes,
      deps.usuarios as unknown as UsuariosRepositoryPort,
    ).ejecutar(CLIENTE_ID);

    expect(detalle.cuenta?.estado).toBe('PENDIENTE_PRIMER_INGRESO');
  });

  it('una cuenta desactivada queda en DESACTIVADA', async () => {
    const deps = crearDobles();
    jest
      .mocked(deps.usuarios.buscarPorClienteId)
      .mockResolvedValue(usuarioDeCuenta({ activo: false }));

    const detalle = await new ObtenerClienteUseCase(
      deps.clientes,
      deps.usuarios as unknown as UsuariosRepositoryPort,
    ).ejecutar(CLIENTE_ID);

    expect(detalle.cuenta?.estado).toBe('DESACTIVADA');
  });

  it('un cliente sin cuenta devuelve cuenta null', async () => {
    const deps = crearDobles();

    const detalle = await new ObtenerClienteUseCase(
      deps.clientes,
      deps.usuarios as unknown as UsuariosRepositoryPort,
    ).ejecutar(CLIENTE_ID);

    expect(detalle.cuenta).toBeNull();
  });

  it('404 si el cliente no existe', async () => {
    const deps = crearDobles(null);

    await expect(
      new ObtenerClienteUseCase(
        deps.clientes,
        deps.usuarios as unknown as UsuariosRepositoryPort,
      ).ejecutar(CLIENTE_ID),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });
});

describe('CambiarActivoClienteUseCase', () => {
  it('422 CLIENTE_ANONIMIZADO al reactivar un cliente anonimizado, sin tocar nada', async () => {
    const deps = crearDobles(crearCliente({ identificacion: 'ANON-1a2b3c4d', activo: false }));

    await expect(cambiarActivo(deps).ejecutar(CLIENTE_ID, true)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'activo', motivo: 'CLIENTE_ANONIMIZADO' },
    });
    expect(deps.clientes.actualizar).not.toHaveBeenCalled();
  });

  it('404 si el cliente no existe', async () => {
    const deps = crearDobles(null);

    await expect(cambiarActivo(deps).ejecutar(CLIENTE_ID, false)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.clientes.actualizar).not.toHaveBeenCalled();
  });

  it.each([false, true])('es idempotente al dejar el cliente con activo=%s', async (activo) => {
    const cliente = crearCliente({ activo });
    const deps = crearDobles(cliente);

    await expect(cambiarActivo(deps).ejecutar(CLIENTE_ID, activo)).resolves.toBe(cliente);
    expect(deps.clientes.actualizar).toHaveBeenCalledWith(CLIENTE_ID, { activo });
    expect(deps.usuarios.cambiarActivoDeCliente).toHaveBeenCalledWith(CLIENTE_ID, activo);
  });

  it('desactivar el cliente desactiva su cuenta y cierra sus sesiones (D3)', async () => {
    const deps = crearDobles(crearCliente({ activo: true }));

    await cambiarActivo(deps).ejecutar(CLIENTE_ID, false);

    expect(deps.usuarios.cambiarActivoDeCliente).toHaveBeenCalledWith(CLIENTE_ID, false);
    expect(deps.sesiones.cerrarTodas).toHaveBeenCalledWith(USUARIO_ID);
  });

  it('reactivar el cliente reactiva la cuenta sin cerrar sesiones (D3)', async () => {
    const deps = crearDobles(crearCliente({ activo: false }));

    await cambiarActivo(deps).ejecutar(CLIENTE_ID, true);

    expect(deps.usuarios.cambiarActivoDeCliente).toHaveBeenCalledWith(CLIENTE_ID, true);
    expect(deps.sesiones.cerrarTodas).not.toHaveBeenCalled();
  });

  it('un cliente sin cuenta se desactiva sin tocar sesiones', async () => {
    const deps = crearDobles(crearCliente({ activo: true }), null);

    await cambiarActivo(deps).ejecutar(CLIENTE_ID, false);

    expect(deps.sesiones.cerrarTodas).not.toHaveBeenCalled();
  });
});
