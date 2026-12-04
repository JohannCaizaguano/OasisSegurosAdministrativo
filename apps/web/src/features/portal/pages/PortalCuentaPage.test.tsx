import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from '@/features/auth/api';
import { useAuthStore } from '@/lib/auth-store';

import { PortalCuentaPage } from './PortalCuentaPage';

vi.mock('@/features/auth/api', () => ({
  authApi: { me: vi.fn(), cambiarContrasena: vi.fn(), logout: vi.fn(), aceptarPolitica: vi.fn() },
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
});
