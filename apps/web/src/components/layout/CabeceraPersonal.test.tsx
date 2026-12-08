import type { UsuarioSesion } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';
import { useAuthStore } from '@/lib/auth-store';

import { CabeceraPersonal } from './CabeceraPersonal';

vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { indicadores: vi.fn() } }));
vi.mock('@/features/clientes/api', () => ({ clientesApi: { listar: vi.fn() } }));

const USUARIO: UsuarioSesion = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'ana@oasis.com',
  rol: 'OPERADOR',
  nombre: 'Ana Villacís',
  clienteId: null,
};

function escritorio() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta: string) =>
      ({
        matches: consulta.includes('760px'),
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

function montar(ruta = '/') {
  useAuthStore.setState({ accessToken: 'token', usuario: USUARIO, autenticado: true });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>
        <CabeceraPersonal />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(dashboardApi.indicadores).mockReturnValue(new Promise(() => undefined));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.useRealTimers();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('CabeceraPersonal', () => {
  it('en escritorio pone el buscador a la izquierda y los avisos a la derecha', () => {
    escritorio();
    const { container } = montar();

    const cabecera = container.querySelector('[data-cabecera="personal"]');
    expect(cabecera).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Buscar cliente, póliza o recibo' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisos' })).toBeInTheDocument();
  });

  it('en el teléfono abre el buscador desde «Buscar»', () => {
    montar();

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(
      screen.getByRole('combobox', { name: 'Buscar cliente, póliza o recibo' }),
    ).toBeInTheDocument();
  });

  it('toma el nombre de la sesión y no lo escribe a mano', () => {
    montar();

    expect(screen.getByTestId('menu-usuario')).toHaveTextContent('Cuenta de Ana Villacís');
  });

  it('en el teléfono lleva la cuenta; en escritorio la cuenta vive en el riel', () => {
    montar();
    expect(screen.getByTestId('menu-usuario')).toBeInTheDocument();
    cleanup();

    escritorio();
    montar();
    expect(screen.queryByTestId('menu-usuario')).not.toBeInTheDocument();
  });

  it('en escritorio da la fecha de hoy en Guayaquil', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T15:00:00Z'));
    escritorio();
    montar();

    expect(screen.getByText('lunes 30 nov')).toBeInTheDocument();
  });

  it('en una subpágina pone las migas con el tramo anterior como enlace', () => {
    escritorio();
    montar('/polizas/abc');

    const migas = screen.getByRole('navigation', { name: 'Migas de pan' });
    expect(migas).toHaveTextContent('Detalle de póliza');
    expect(screen.getByRole('link', { name: 'Pólizas' })).toHaveAttribute('href', '/polizas');
  });

  it('una página principal no lleva migas', () => {
    escritorio();
    montar('/pagos');

    expect(screen.queryByRole('navigation', { name: 'Migas de pan' })).not.toBeInTheDocument();
  });

  it('muestra el cargo en el menú del personal cuando existe y no deja separador si es nulo (HU-55)', () => {
    useAuthStore.setState({
      accessToken: 'token',
      usuario: { ...USUARIO, cargo: 'Asesora Comercial' },
      autenticado: true,
    });
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={cliente}>
        <MemoryRouter>
          <CabeceraPersonal />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('menu-usuario')).toHaveTextContent('Operador · Asesora Comercial');
    cleanup();

    montar();
    expect(screen.getByTestId('menu-usuario')).toHaveTextContent('Operador');
    expect(screen.getByTestId('menu-usuario')).not.toHaveTextContent('Operador ·');
  });
});
