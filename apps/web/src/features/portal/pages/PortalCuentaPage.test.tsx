import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from '@/features/auth/api';
import { portalApi } from '@/features/portal/api';
import { useAuthStore } from '@/lib/auth-store';

import { PortalCuentaPage } from './PortalCuentaPage';

vi.mock('@/features/auth/api', () => ({
  authApi: {
    me: vi.fn(),
    cambiarContrasena: vi.fn(),
    logout: vi.fn(),
    aceptarPolitica: vi.fn(),
    sesiones: vi.fn(),
    cerrarSesionActiva: vi.fn(),
    cerrarOtrasSesiones: vi.fn(),
  },
}));
vi.mock('@/features/portal/api', () => ({
  portalApi: { actualizarMiPerfil: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PortalCuentaPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(authApi.sesiones).mockResolvedValue([]);
  vi.mocked(authApi.me).mockResolvedValue({
    id: '99999999-9999-4999-8999-999999999999',
    email: 'ana@example.com',
    rol: 'CLIENTE',
    nombre: 'Ana Pérez',
    clienteId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    debeCambiarContrasena: false,
    politicaPendiente: false,
    politicaAceptadaEn: '2026-11-27T15:00:00.000Z',
  });
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'ana@example.com',
      nombre: 'Ana Pérez',
      rol: 'CLIENTE',
      clienteId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('PortalCuentaPage', () => {
  it('muestra los datos, los requisitos de la contraseña y la política aceptada con su fecha', async () => {
    montar();

    expect(await screen.findByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeInTheDocument();
    expect(screen.getByText('ana@example.com')).toBeInTheDocument();
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Cambiar contraseña' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Requisitos de la contraseña' })).toBeInTheDocument();
    expect(screen.getByText('Política de datos personales')).toBeInTheDocument();
    expect(screen.getByText('Aceptada el 27/11/2026')).toBeInTheDocument();
  });

  it('permite actualizar correo, teléfono y dirección contra PATCH /mi-perfil (HU-47)', async () => {
    vi.mocked(portalApi.actualizarMiPerfil).mockResolvedValue({
      email: 'ana.nueva@example.com',
      telefono: '0987654321',
      direccion: 'Av. Amazonas 123 y Colón',
    });
    montar();

    expect(
      await screen.findByRole('heading', { name: 'Mis datos de contacto' }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'ANA.NUEVA@EXAMPLE.COM' },
    });
    fireEvent.change(screen.getByLabelText('Teléfono'), {
      target: { value: '0987654321' },
    });
    fireEvent.change(screen.getByLabelText('Dirección'), {
      target: { value: 'Av. Amazonas 123 y Colón' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contacto' }));

    await waitFor(() =>
      expect(portalApi.actualizarMiPerfil).toHaveBeenCalledWith({
        email: 'ana.nueva@example.com',
        telefono: '0987654321',
        direccion: 'Av. Amazonas 123 y Colón',
      }),
    );
  });

  it('valida teléfono corto antes de enviar datos de contacto (HU-47)', async () => {
    montar();
    await screen.findByRole('heading', { name: 'Mis datos de contacto' });

    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contacto' }));

    expect(
      await screen.findByText('El teléfono debe tener al menos 7 caracteres'),
    ).toBeInTheDocument();
    expect(portalApi.actualizarMiPerfil).not.toHaveBeenCalled();
  });

  it('integra la tarjeta de sesiones activas en el portal (HU-64)', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Sesiones activas' })).toBeInTheDocument();
  });
});
