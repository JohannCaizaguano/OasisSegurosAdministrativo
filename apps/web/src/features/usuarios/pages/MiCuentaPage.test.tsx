import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { authApi } from '@/features/auth/api';

import { MiCuentaPage } from './MiCuentaPage';

vi.mock('@/features/auth/api', () => ({
  authApi: {
    login: vi.fn(),
    logout: vi.fn(),
    me: vi.fn(),
    refrescar: vi.fn(),
    cambiarContrasena: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const cambiarContrasena = vi.mocked(authApi.cambiarContrasena);

function montar() {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'operador@oasis.com',
      rol: 'OPERADOR',
      nombre: 'Ana Operadora',
      clienteId: null,
    },
  });
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <MiCuentaPage />
    </QueryClientProvider>,
  );
}

function llenar(actual: string, nueva: string, confirmacion: string) {
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: actual } });
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: nueva } });
  fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
    target: { value: confirmacion },
  });
  fireEvent.click(screen.getByTestId('boton-cambiar-contrasena'));
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('MiCuentaPage · datos de la sesión', () => {
  it('muestra nombre, correo, rol y el estado del último ingreso, de solo lectura', () => {
    montar();

    expect(screen.getByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeInTheDocument();
    const datos = screen.getByTestId('datos-cuenta');
    expect(within(datos).getByText('Ana Operadora')).toBeInTheDocument();
    expect(within(datos).getByText('operador@oasis.com')).toBeInTheDocument();
    expect(within(datos).getByText('Operador')).toBeInTheDocument();
    expect(within(datos).getByText('Último ingreso')).toBeInTheDocument();
    expect(within(datos).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('lleva el formulario en el ancla #contrasena', () => {
    montar();

    expect(document.getElementById('contrasena')).toContainElement(
      screen.getByTestId('formulario-contrasena'),
    );
  });
});

describe('MiCuentaPage · requisitos de la contraseña', () => {
  it('marca en vivo los tres requisitos obligatorios y mide la fuerza', () => {
    montar();
    const requisitos = screen.getByRole('list', { name: 'Requisitos de la contraseña' });
    expect(within(requisitos).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Todos los requisitos son obligatorios.')).toBeInTheDocument();
    expect(within(requisitos).getByText('Un número').closest('li')).toHaveAttribute(
      'data-cumple',
      'false',
    );

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'Nueva.Clave12345' },
    });

    for (const item of within(requisitos).getAllByRole('listitem')) {
      expect(item).toHaveAttribute('data-cumple', 'true');
    }
    expect(screen.getByTestId('fuerza-contrasena')).toHaveTextContent('Fuerte');
  });

  it('exige 12 caracteres, mayúscula, minúscula y un número', () => {
    montar();
    const requisitos = screen.getByRole('list', { name: 'Requisitos de la contraseña' });

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'abcdefghij' },
    });

    expect(within(requisitos).getByText('12 caracteres o más').closest('li')).toHaveAttribute(
      'data-cumple',
      'false',
    );
    expect(within(requisitos).getByText('Mayúscula y minúscula').closest('li')).toHaveAttribute(
      'data-cumple',
      'false',
    );
    expect(within(requisitos).getByText('Un número').closest('li')).toHaveAttribute(
      'data-cumple',
      'false',
    );
  });

  it('muestra u oculta cada contraseña con el botón del campo', () => {
    montar();

    fireEvent.click(
      screen.getAllByRole('button', { name: /Mostrar contraseña/ })[1] as HTMLElement,
    );

    expect(screen.getByLabelText('Nueva contraseña')).toHaveAttribute('type', 'text');
  });
});

describe('MiCuentaPage · cambio de contraseña', () => {
  it('no deja guardar una contraseña de 8 sin mayúscula ni número', () => {
    montar();

    llenar('Actual.123', 'abcdefgh', 'abcdefgh');

    const boton = screen.getByTestId('boton-cambiar-contrasena');
    expect(boton).toBeDisabled();
    expect(screen.getByTestId('motivo-cambio')).toHaveTextContent('12 caracteres o más');
    expect(screen.getByTestId('motivo-cambio')).toHaveTextContent('mayúscula y minúscula');
    expect(screen.getByTestId('motivo-cambio')).toHaveTextContent('un número');
    fireEvent.click(boton);
    expect(cambiarContrasena).not.toHaveBeenCalled();
  });

  it('rechaza al enviar una contraseña de 9 con mayúscula y número, pero corta', async () => {
    montar();

    llenar('Actual.123', 'Abcdefgh1', 'Abcdefgh1');

    expect(screen.getByTestId('boton-cambiar-contrasena')).toBeDisabled();
    fireEvent.submit(screen.getByTestId('formulario-contrasena'));

    expect(
      await screen.findByText('La nueva contraseña debe cumplir los tres requisitos'),
    ).toBeInTheDocument();
    expect(cambiarContrasena).not.toHaveBeenCalled();
  });

  it('con los requisitos cumplidos pide que la confirmación coincida', async () => {
    montar();

    llenar('Actual.123', 'Nueva.Clave12', 'otra-distinta');

    expect(screen.getByTestId('boton-cambiar-contrasena')).toBeEnabled();
    expect(
      await screen.findByText('La confirmación no coincide con la nueva contraseña'),
    ).toBeInTheDocument();
    expect(cambiarContrasena).not.toHaveBeenCalled();
  });

  it('muestra el error de la contraseña actual en su campo', async () => {
    cambiarContrasena.mockRejectedValue(
      new ApiError(
        {
          statusCode: 400,
          code: 'VALIDACION',
          message: 'La contraseña actual no es correcta',
          details: [{ path: ['actual'], message: 'La contraseña actual no es correcta' }],
        },
        400,
      ),
    );
    montar();

    llenar('Incorrecta.1', 'Nueva.Clave12', 'Nueva.Clave12');

    expect(await screen.findByText('La contraseña actual no es correcta')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña actual')).toHaveAttribute('aria-invalid', 'true');
  });

  it('al cambiarla envía actual y nueva, y limpia el formulario', async () => {
    cambiarContrasena.mockResolvedValue({
      accessToken: 'token-nuevo',
      usuario: {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'operador@oasis.com',
        rol: 'OPERADOR',
        nombre: 'Ana Operadora',
        clienteId: null,
      },
    });
    montar();

    llenar('Actual.123', 'Nueva.Clave12', 'Nueva.Clave12');

    await waitFor(() =>
      expect(cambiarContrasena).toHaveBeenCalledWith({
        actual: 'Actual.123',
        nueva: 'Nueva.Clave12',
      }),
    );
    await waitFor(() => expect(screen.getByLabelText('Nueva contraseña')).toHaveValue(''));
  });
});
