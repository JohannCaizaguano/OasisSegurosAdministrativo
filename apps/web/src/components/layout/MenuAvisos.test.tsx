import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { carteraApi } from '@/features/cartera/api';
import { pagosApi } from '@/features/pagos/api';

import { MenuAvisos } from './MenuAvisos';

vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));
vi.mock('@/features/cartera/api', () => ({ carteraApi: { listar: vi.fn() } }));

function paginado(total: number) {
  return { data: [], meta: { page: 1, pageSize: 1, total, totalPages: Math.max(total, 1) } };
}

function avisos({ porValidar, vencidas }: { porValidar: number; vencidas: number }) {
  vi.mocked(pagosApi.porValidar).mockResolvedValue(paginado(porValidar));
  vi.mocked(carteraApi.listar).mockResolvedValue(paginado(vencidas));
}

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <MenuAvisos />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function abrir() {
  const boton = await screen.findByTestId('menu-avisos');
  fireEvent.pointerDown(boton, { button: 0 });
  fireEvent.click(boton);
  return boton;
}

beforeEach(() => avisos({ porValidar: 0, vencidas: 0 }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MenuAvisos', () => {
  it('cuenta lo pendiente en el nombre del botón y en el punto de error', async () => {
    avisos({ porValidar: 3, vencidas: 2 });
    montar();

    const boton = await screen.findByRole('button', { name: 'Avisos: 5 pendientes' });
    expect(boton).toBeInTheDocument();
    expect(screen.getByTestId('punto-aviso')).toBeInTheDocument();
  });

  it('lista pagos por validar y cuotas vencidas con su enlace ya filtrado', async () => {
    avisos({ porValidar: 3, vencidas: 2 });
    montar();
    await abrir();

    const pagos = await screen.findByRole('menuitem', { name: 'Pagos por validar, 3' });
    expect(pagos).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
    expect(screen.getByRole('menuitem', { name: 'Cuotas vencidas, 2' })).toHaveAttribute(
      'href',
      '/cartera?vista=VENCIDAS',
    );
  });

  it('con todo en cero no muestra el punto y dice «Nada pendiente»', async () => {
    montar();
    const boton = await screen.findByTestId('menu-avisos');
    expect(boton).toHaveAttribute('aria-label', 'Avisos');

    await abrir();

    expect(await screen.findByText('Nada pendiente')).toBeInTheDocument();
    expect(screen.queryByTestId('punto-aviso')).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('se abre con la campana y se cierra con Esc', async () => {
    avisos({ porValidar: 1, vencidas: 0 });
    montar();
    await abrir();
    expect(await screen.findByRole('menuitem', { name: 'Pagos por validar, 1' })).toBeVisible();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });
});
