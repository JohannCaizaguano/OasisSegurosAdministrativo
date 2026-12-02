import type { Rol } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { carteraApi } from '@/features/cartera/api';
import { pagosApi } from '@/features/pagos/api';
import { verificacionApi } from '@/features/verificacion/api';
import { useAuthStore } from '@/lib/auth-store';

import { rutas } from './router';

vi.mock('@/features/verificacion/api', () => ({ verificacionApi: { obtener: vi.fn() } }));
vi.mock('@/features/auth/api', () => ({
  authApi: { me: vi.fn().mockResolvedValue({}), logout: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));
vi.mock('@/features/cartera/api', () => ({ carteraApi: { listar: vi.fn() } }));
vi.mock('@/features/usuarios/pages/UsuariosPage', () => ({
  UsuariosPage: () => <p>Cuentas del personal</p>,
}));
vi.mock('@/features/dashboard/pages/DashboardPage', () => ({
  DashboardPage: () => <p>Panel de inicio</p>,
}));

const CODIGO = 'RC-0123456789AB';

function entrar(rol: Rol) {
  useAuthStore.setState({
    accessToken: 't',
    autenticado: true,
    usuario: { id: 'u1', email: 'x@oasis.com', nombre: 'X', rol },
  });
}

function montar(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.mocked(verificacionApi.obtener).mockResolvedValue({
    codigo: CODIGO,
    estado: 'AUTENTICO',
    hashRecibo: `0x${'a'.repeat(64)}`,
    chainId: 80002,
    verificadoEn: '2026-10-20T16:00:00.000Z',
  });
  const paginado = { data: [], meta: { page: 1, pageSize: 1, total: 0, totalPages: 1 } };
  vi.mocked(pagosApi.porValidar).mockResolvedValue(paginado);
  vi.mocked(carteraApi.listar).mockResolvedValue(paginado);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('rutas de verificación (HU-28)', () => {
  it('sin sesión, la URL del QR lleva al login y, tras entrar, vuelve a ese código', async () => {
    const router = montar(`/recibos/verificar/${CODIGO}`);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(verificacionApi.obtener).not.toHaveBeenCalled();

    act(() => entrar('CLIENTE'));

    expect(await screen.findByTestId('resultado-verificacion')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/recibos/verificar/${CODIGO}`);
    expect(verificacionApi.obtener).toHaveBeenCalledWith(CODIGO);
  });

  it.each<Rol>(['ADMIN', 'OPERADOR', 'CLIENTE'])('el %s abre la verificación', async (rol) => {
    entrar(rol);
    const router = montar(`/recibos/verificar/${CODIGO}`);
    expect(await screen.findByTestId('resultado-verificacion')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/recibos/verificar/${CODIGO}`);
  });
});

describe('ruta del hub Admin. (D2)', () => {
  it('el ADMIN abre el hub y ve sus pestañas', async () => {
    entrar('ADMIN');
    const router = montar('/admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Admin.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('aria-current', 'page');
    expect(router.state.location.pathname).toBe('/admin');
  });

  it('el OPERADOR no entra al hub: vuelve al inicio', async () => {
    entrar('OPERADOR');
    const router = montar('/admin');

    expect(await screen.findByText('Panel de inicio')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('ruta desconocida', () => {
  it('muestra la página 404 con identidad y la salida al inicio', async () => {
    montar('/no-existe');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' }),
    ).toBeInTheDocument();
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Oasis Seguros' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/');
  });
});
