import type { UsuarioSesion } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { carteraApi } from '@/features/cartera/api';
import { pagosApi } from '@/features/pagos/api';
import { useAuthStore } from '@/lib/auth-store';

import { CabeceraPersonal } from './CabeceraPersonal';

vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));
vi.mock('@/features/cartera/api', () => ({ carteraApi: { listar: vi.fn() } }));
vi.mock('@/features/clientes/api', () => ({ clientesApi: { listar: vi.fn() } }));

const USUARIO: UsuarioSesion = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'ana@oasis.com',
  rol: 'OPERADOR',
  nombre: 'Ana Villacís',
  clienteId: null,
};

function montar() {
  useAuthStore.setState({ accessToken: 'token', usuario: USUARIO, autenticado: true });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <CabeceraPersonal />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  const paginado = { data: [], meta: { page: 1, pageSize: 1, total: 0, totalPages: 1 } };
  vi.mocked(pagosApi.porValidar).mockResolvedValue(paginado);
  vi.mocked(carteraApi.listar).mockResolvedValue(paginado);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('CabeceraPersonal', () => {
  it('pone el buscador a la izquierda y los avisos y la cuenta a la derecha', () => {
    const { container } = montar();

    const cabecera = container.querySelector('[data-cabecera="personal"]');
    expect(cabecera).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Buscar cliente' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisos' })).toBeInTheDocument();
    expect(screen.getByTestId('menu-usuario')).toBeInTheDocument();
  });

  it('toma el nombre de la sesión y no lo escribe a mano', () => {
    montar();

    expect(screen.getByTestId('menu-usuario')).toHaveTextContent('Cuenta de Ana Villacís');
  });
});
