import type { Rol } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';

import { RielPersonal } from './RielPersonal';

vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));

function porValidar(total: number) {
  vi.mocked(pagosApi.porValidar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 1, total, totalPages: Math.max(total, 1) },
  });
}

const ORDEN_BASE = ['Inicio', 'Clientes', 'Pólizas', 'Pagos', 'Cartera', 'Recibos'];

function montar(rol: Rol, ruta = '/') {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>
        <RielPersonal rol={rol} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function riel() {
  return within(screen.getByRole('navigation', { name: 'Navegación principal' }));
}

function textos() {
  return riel()
    .getAllByRole('link')
    .map((enlace) => enlace.textContent);
}

beforeEach(() => porValidar(0));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RielPersonal', () => {
  it('ordena el riel del OPERADOR sin «Admin.»', () => {
    montar('OPERADOR');

    expect(textos()).toEqual(ORDEN_BASE);
  });

  it('cierra el riel del ADMIN con «Admin.» al final', () => {
    montar('ADMIN');

    expect(textos()).toEqual([...ORDEN_BASE, 'Admin.']);
    expect(riel().getByRole('link', { name: 'Admin.' })).toHaveAttribute('href', '/admin');
  });

  it.each(['ADMIN', 'OPERADOR'] as const)('el %s ya no ve los ítems que pasaron al hub', (rol) => {
    montar(rol);

    for (const texto of ['Verificar recibo', 'Aseguradoras', 'Usuarios', 'Bitácora']) {
      expect(riel().queryByRole('link', { name: texto }), texto).not.toBeInTheDocument();
    }
  });

  it('no muestra el avatar: la cuenta vive en la cabecera', () => {
    montar('ADMIN');

    expect(screen.queryByTestId('menu-usuario')).not.toBeInTheDocument();
  });

  it('conserva el isologo y marca en oro el ítem activo', () => {
    montar('OPERADOR', '/pagos');

    expect(riel().getByRole('img', { name: 'Oasis Seguros' })).toBeInTheDocument();
    expect(riel().getByRole('link', { name: 'Pagos' })).toHaveAttribute('aria-current', 'page');
    expect(riel().getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  });

  it('marca «Recibos» también en la verificación, que ya no es un ítem', () => {
    montar('ADMIN', '/recibos/verificar');

    expect(riel().getByRole('link', { name: 'Recibos' })).toHaveAttribute('aria-current', 'page');
  });

  it('marca «Admin.» en el hub', () => {
    montar('ADMIN', '/admin');

    expect(riel().getByRole('link', { name: 'Admin.' })).toHaveAttribute('aria-current', 'page');
  });

  it('conserva la píldora dorada de pagos por validar y abre la lista filtrada', async () => {
    porValidar(7);
    montar('OPERADOR');

    const enlace = await riel().findByRole('link', { name: 'Pagos, 7 por validar' });
    expect(enlace).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
    expect(within(enlace).getByTestId('pildora-por-validar')).toHaveTextContent('7');
  });
});
