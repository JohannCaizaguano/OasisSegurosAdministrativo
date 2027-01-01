import type { CuentaClienteItem, RespuestaPaginada, Usuario } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { UsuariosPage } from './UsuariosPage';
import { usuariosApi } from '../api';

vi.mock('../api', () => ({
  usuariosApi: {
    listar: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    desactivar: vi.fn(),
    reactivar: vi.fn(),
    restablecerContrasena: vi.fn(),
    listarCuentasCliente: vi.fn(),
    corregirCorreoCliente: vi.fn(),
    restablecerContrasenaCliente: vi.fn(),
    desactivarCuentaCliente: vi.fn(),
    reactivarCuentaCliente: vi.fn(),
  },
}));

const listar = vi.mocked(usuariosApi.listar);
const crear = vi.mocked(usuariosApi.crear);
const actualizar = vi.mocked(usuariosApi.actualizar);
const desactivar = vi.mocked(usuariosApi.desactivar);

const ADMIN_ID = '11111111-1111-1111-1111-111111111111';
const OPERADOR_ID = '22222222-2222-2222-2222-222222222222';

const ADMIN: Usuario = {
  id: ADMIN_ID,
  email: 'admin@oasis.com',
  nombre: 'Administrador Oasis',
  rol: 'ADMIN',
  activo: true,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const OPERADOR: Usuario = {
  id: OPERADOR_ID,
  email: 'operador@oasis.com',
  nombre: 'Operador Oasis',
  rol: 'OPERADOR',
  activo: true,
  createdAt: '2026-10-02T12:00:00.000Z',
  updatedAt: '2026-10-02T12:00:00.000Z',
};

function respuesta(items: Usuario[]): RespuestaPaginada<Usuario> {
  return {
    data: items,
    meta: { page: 1, pageSize: 20, total: items.length, totalPages: 1 },
  };
}

function montar(incrustada = false) {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: ADMIN_ID,
      email: 'admin@oasis.com',
      rol: 'ADMIN',
      nombre: 'Administrador Oasis',
      clienteId: null,
    },
  });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <UsuariosPage incrustada={incrustada} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function abrirMenu(usuarioId: string) {
  const boton = screen.getByTestId(`menu-usuario-${usuarioId}`);
  fireEvent.pointerDown(boton, { button: 0 });
  fireEvent.click(boton);
}

function llenarNuevoUsuario(email: string) {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nuevo Operador' } });
  fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: email } });
}

beforeEach(() => {
  vi.clearAllMocks();
  listar.mockResolvedValue(respuesta([ADMIN, OPERADOR]));
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('UsuariosPage', () => {
  it('lista usuarios del personal con su estado', async () => {
    montar();

    expect(await screen.findByText('Operador Oasis')).toBeInTheDocument();
    expect(screen.getByText('admin@oasis.com')).toBeInTheDocument();
    expect(screen.getAllByText('Activa')).toHaveLength(2);
  });

  it('muestra la contraseña temporal una sola vez tras crear', async () => {
    listar.mockResolvedValue(respuesta([]));
    crear.mockResolvedValue({ usuario: OPERADOR, contrasenaTemporal: 'Temporal.123' });
    montar();

    fireEvent.click(screen.getByTestId('boton-nuevo-usuario'));
    llenarNuevoUsuario('nuevo@oasis.com');
    fireEvent.click(screen.getByTestId('boton-guardar-usuario'));

    expect(await screen.findByText('Temporal.123')).toBeInTheDocument();
    expect(screen.getByText('Esta contraseña no se volverá a mostrar.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByText('Temporal.123')).not.toBeInTheDocument());
  });

  it('muestra el error de correo duplicado en el campo', async () => {
    listar.mockResolvedValue(respuesta([]));
    crear.mockRejectedValue(
      new ApiError(
        {
          statusCode: 409,
          code: 'CONFLICTO',
          message: 'Ya existe un usuario con ese correo',
          details: { campo: 'email', motivo: 'CORREO_DUPLICADO' },
        },
        409,
      ),
    );
    montar();

    fireEvent.click(screen.getByTestId('boton-nuevo-usuario'));
    llenarNuevoUsuario('admin@oasis.com');
    fireEvent.click(screen.getByTestId('boton-guardar-usuario'));

    expect(await screen.findByText('Ya existe un usuario con ese correo')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
  });

  it('pide confirmación antes de desactivar', async () => {
    montar();
    await screen.findByText('Operador Oasis');

    abrirMenu(OPERADOR_ID);
    fireEvent.click(await screen.findByText('Desactivar'));

    expect(await screen.findByText(/Se cerrarán todas sus sesiones/)).toBeInTheDocument();
    expect(desactivar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirmar-accion'));
    await waitFor(() => expect(desactivar).toHaveBeenCalledWith(OPERADOR_ID));
  });

  it('no ofrece desactivarse a uno mismo', async () => {
    montar();
    await screen.findByText('Administrador Oasis');

    abrirMenu(ADMIN_ID);
    await screen.findByText('Editar');

    expect(screen.queryByText('Desactivar')).not.toBeInTheDocument();
    expect(screen.queryByText('Restablecer contraseña')).not.toBeInTheDocument();
  });
});

describe('UsuariosPage · filas y diálogos', () => {
  it('cada fila dice el rol en palabras y desde cuándo existe la cuenta', async () => {
    montar();

    await screen.findByText('Operador Oasis');
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByText('Operador')).toBeInTheDocument();
    expect(screen.getByText(/Alta 02\/10\/2026/)).toBeInTheDocument();
  });

  it('dentro del hub no repite el título y deja la acción en la tarjeta', async () => {
    montar(true);

    await screen.findByText('Operador Oasis');
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: '2 cuentas del personal' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('boton-nuevo-usuario')).toBeInTheDocument();
  });

  it('usa la lista compartida y oculta el rol en el teléfono', async () => {
    montar();
    await screen.findByText('Operador Oasis');

    const tabla = screen.getByRole('table', { name: 'Usuarios del personal' });
    expect(within(tabla).getByRole('columnheader', { name: 'Rol' })).toHaveClass('hidden');
    expect(within(tabla).getByRole('columnheader', { name: 'Estado' })).not.toHaveClass('hidden');
  });

  it('el lápiz de la fila abre la edición con sus datos', async () => {
    montar();
    await screen.findByText('Operador Oasis');

    fireEvent.click(screen.getByRole('button', { name: 'Editar a Operador Oasis' }));

    expect(await screen.findByRole('heading', { name: 'Editar usuario' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Operador Oasis');
  });

  it('al copiar la contraseña temporal el botón confirma «Copiada»', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    listar.mockResolvedValue(respuesta([]));
    crear.mockResolvedValue({ usuario: OPERADOR, contrasenaTemporal: 'Temporal.123' });
    montar();

    fireEvent.click(screen.getByTestId('boton-nuevo-usuario'));
    llenarNuevoUsuario('nuevo@oasis.com');
    fireEvent.click(screen.getByTestId('boton-guardar-usuario'));
    fireEvent.click(await screen.findByTestId('boton-copiar-contrasena'));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Temporal.123'));
    expect(await screen.findByTestId('boton-copiar-contrasena')).toHaveTextContent('Copiada');
  });
});

describe('UsuariosPage · paginación', () => {
  it('pide 8 filas y muestra el rango que se está viendo', async () => {
    listar.mockResolvedValue({
      data: [ADMIN, OPERADOR],
      meta: { page: 1, pageSize: 8, total: 12, totalPages: 2 },
    });
    montar();

    await screen.findByText('Operador Oasis');
    expect(listar).toHaveBeenCalledWith(1, 8, { ordenarPor: 'createdAt', direccion: 'desc' });
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 12');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(2, 8, { ordenarPor: 'createdAt', direccion: 'desc' }),
    );
    expect(await screen.findByText(/Mostrando/)).toHaveTextContent('Mostrando 9–12 de 12');
  });
});

describe('UsuariosPage · Cuentas de clientes (HU-60)', () => {
  const CUENTA_CLIENTE: CuentaClienteItem = {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'ana@example.com',
    nombre: 'Ana Pérez',
    activo: true,
    debeCambiarContrasena: false,
    clienteId: '44444444-4444-4444-8444-444444444444',
    clienteNombre: 'Ana Pérez',
    clienteIdentificacion: '1710034065',
    clienteActivo: true,
    createdAt: '2026-10-05T12:00:00.000Z',
  };

  beforeEach(() => {
    vi.mocked(usuariosApi.listarCuentasCliente).mockResolvedValue({
      data: [CUENTA_CLIENTE],
      meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
    });
  });

  it('cambia a la vista «Cuentas de clientes», muestra «Último ingreso» y permite restablecer contraseña', async () => {
    vi.mocked(usuariosApi.restablecerContrasenaCliente).mockResolvedValue({
      contrasenaTemporal: 'Cliente.Temp9',
      correoEnviado: false,
    });
    montar();
    await screen.findByText('Operador Oasis');

    fireEvent.click(screen.getByRole('button', { name: 'Cuentas de clientes' }));

    expect(await screen.findByText('ana@example.com')).toBeInTheDocument();
    const tabla = screen.getByRole('table', { name: 'Cuentas de clientes' });
    expect(within(tabla).getByRole('columnheader', { name: 'Último ingreso' })).toBeInTheDocument();
    expect(within(tabla).getByText('Nunca')).toBeInTheDocument();

    const menu = screen.getByTestId(`menu-cuenta-cliente-${CUENTA_CLIENTE.id}`);
    fireEvent.pointerDown(menu, { button: 0 });
    fireEvent.click(menu);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Restablecer contraseña' }));

    const confirmacion = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Restablecer' }));

    expect(await screen.findByText('Cliente.Temp9')).toBeInTheDocument();
    expect(screen.getByText(/No se pudo enviar el correo/i)).toBeInTheDocument();
  });

  it('desactivar cuenta de cliente aclara que no desactiva al cliente', async () => {
    vi.mocked(usuariosApi.desactivarCuentaCliente).mockResolvedValue({
      ...CUENTA_CLIENTE,
      activo: false,
    });
    montar();
    await screen.findByText('Operador Oasis');

    fireEvent.click(screen.getByRole('button', { name: 'Cuentas de clientes' }));
    await screen.findByText('ana@example.com');

    const menu = screen.getByTestId(`menu-cuenta-cliente-${CUENTA_CLIENTE.id}`);
    fireEvent.pointerDown(menu, { button: 0 });
    fireEvent.click(menu);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Desactivar cuenta' }));

    const confirmacion = await screen.findByRole('alertdialog');
    expect(confirmacion).toHaveTextContent(/no desactiva al cliente/i);
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Desactivar cuenta' }));

    await waitFor(() =>
      expect(usuariosApi.desactivarCuentaCliente).toHaveBeenCalledWith(CUENTA_CLIENTE.id),
    );
  });

  it('permite corregir el correo de una cuenta de cliente (HU-61)', async () => {
    vi.mocked(usuariosApi.corregirCorreoCliente).mockResolvedValue({
      ...CUENTA_CLIENTE,
      email: 'ana.corregida@example.com',
    });
    montar();
    await screen.findByText('Operador Oasis');

    fireEvent.click(screen.getByRole('button', { name: 'Cuentas de clientes' }));
    await screen.findByText('ana@example.com');

    const menu = screen.getByTestId(`menu-cuenta-cliente-${CUENTA_CLIENTE.id}`);
    fireEvent.pointerDown(menu, { button: 0 });
    fireEvent.click(menu);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Corregir correo' }));

    const dialogo = await screen.findByRole('dialog', { name: /Corregir correo/i });
    const campoCorreo = within(dialogo).getByLabelText('Nuevo correo electrónico');
    fireEvent.change(campoCorreo, { target: { value: 'ANA.CORREGIDA@EXAMPLE.COM' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar correo' }));

    await waitFor(() =>
      expect(usuariosApi.corregirCorreoCliente).toHaveBeenCalledWith(CUENTA_CLIENTE.id, {
        email: 'ana.corregida@example.com',
      }),
    );
  });
});

describe('UsuariosPage · cargo y corrección de correo (HU-55 y HU-61)', () => {
  it('permite registrar el cargo opcional al crear usuario y lo muestra en la fila solo si existe', async () => {
    listar.mockResolvedValue(
      respuesta([
        { ...ADMIN, cargo: 'Gerente General' },
        { ...OPERADOR, cargo: null },
      ]),
    );
    crear.mockResolvedValue({
      usuario: { ...OPERADOR, cargo: 'Ejecutiva de cuentas' },
      contrasenaTemporal: 'Temporal.123',
    });
    montar();

    expect(await screen.findByText(/Gerente General/)).toBeInTheDocument();
    expect(screen.getByText('operador@oasis.com')).toBeInTheDocument();
    expect(screen.queryByText(/operador@oasis\.com ·/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('boton-nuevo-usuario'));
    llenarNuevoUsuario('nuevo@oasis.com');
    fireEvent.change(screen.getByLabelText('Cargo'), {
      target: { value: 'Ejecutiva de cuentas' },
    });
    fireEvent.click(screen.getByTestId('boton-guardar-usuario'));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'nuevo@oasis.com',
          nombre: 'Nuevo Operador',
          cargo: 'Ejecutiva de cuentas',
        }),
      ),
    );
  });

  it('permite editar el correo y cargo en el diálogo de edición avisando el cierre de sesiones', async () => {
    actualizar.mockResolvedValue({
      ...OPERADOR,
      email: 'operador.nuevo@oasis.com',
      cargo: 'Analista',
    });
    montar();
    await screen.findByText('Operador Oasis');

    fireEvent.click(screen.getByRole('button', { name: 'Editar a Operador Oasis' }));
    const dialogo = await screen.findByRole('dialog');

    expect(within(dialogo).getByText(/cerrará todas las sesiones/i)).toBeInTheDocument();
    const campoCorreo = within(dialogo).getByLabelText('Correo electrónico');
    expect(campoCorreo).toHaveValue('operador@oasis.com');

    fireEvent.change(campoCorreo, { target: { value: 'operador.nuevo@oasis.com' } });
    fireEvent.change(within(dialogo).getByLabelText('Cargo'), { target: { value: 'Analista' } });
    fireEvent.click(within(dialogo).getByTestId('boton-guardar-usuario'));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(OPERADOR_ID, {
        nombre: 'Operador Oasis',
        email: 'operador.nuevo@oasis.com',
        cargo: 'Analista',
      }),
    );
  });
});

describe('UsuariosPage · Último ingreso y ordenamiento (HU-62)', () => {
  it('muestra la fecha formateada en Guayaquil o «Nunca» y envía ordenarPor/direccion al cambiar dirección en personal', async () => {
    listar.mockResolvedValue(
      respuesta([
        { ...ADMIN, ultimoIngresoEn: '2026-10-15T18:30:00.000Z' },
        { ...OPERADOR, ultimoIngresoEn: null },
      ]),
    );
    montar();

    await screen.findByText('Operador Oasis');
    const tabla = screen.getByRole('table', { name: 'Usuarios del personal' });
    expect(within(tabla).getByRole('columnheader', { name: 'Último ingreso' })).toBeInTheDocument();
    expect(within(tabla).getAllByText(/15\/10\/2026/).length).toBeGreaterThanOrEqual(1);
    expect(within(tabla).getByText('Nunca')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('boton-direccion-personal'));

    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(1, 8, { ordenarPor: 'createdAt', direccion: 'asc' }),
    );
  });

  it('muestra último ingreso formateado en cuentas de clientes y envía direccion al cambiar orden', async () => {
    vi.mocked(usuariosApi.listarCuentasCliente).mockResolvedValue({
      data: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          email: 'ana@example.com',
          nombre: 'Ana Pérez',
          activo: true,
          debeCambiarContrasena: false,
          clienteId: '44444444-4444-4444-8444-444444444444',
          clienteNombre: 'Ana Pérez',
          clienteIdentificacion: '1710034065',
          clienteActivo: true,
          ultimoIngresoEn: '2026-10-20T15:00:00.000Z',
          createdAt: '2026-10-05T12:00:00.000Z',
        },
      ],
      meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
    });
    montar();
    await screen.findByText('Operador Oasis');

    fireEvent.click(screen.getByRole('button', { name: 'Cuentas de clientes' }));
    await screen.findByText('ana@example.com');

    const tabla = screen.getByRole('table', { name: 'Cuentas de clientes' });
    expect(within(tabla).getAllByText(/20\/10\/2026/).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTestId('boton-direccion-clientes'));

    await waitFor(() =>
      expect(usuariosApi.listarCuentasCliente).toHaveBeenCalledWith(
        expect.objectContaining({ ordenarPor: 'createdAt', direccion: 'asc' }),
      ),
    );
  });
});
