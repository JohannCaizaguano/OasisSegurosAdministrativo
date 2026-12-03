import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { portalApi } from '../api';
import { reciboPortal } from '../test-datos';
import { PortalRecibosPage } from './PortalRecibosPage';

vi.mock('../api', () => ({ portalApi: { recibos: vi.fn() } }));

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PortalRecibosPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(portalApi.recibos).mockResolvedValue({
    data: [reciboPortal()],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PortalRecibosPage', () => {
  it('lista los recibos con su estado y el enlace a su versión imprimible', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Mis recibos' });
    expect(within(lista).getByText('RC-0123456789AB')).toBeInTheDocument();
    expect(within(lista).getByText('Verificable')).toHaveAttribute('data-estado', 'ANCLADO');
    expect(
      within(lista).getByRole('link', {
        name: 'Ver e imprimir el recibo RC-0123456789AB',
      }),
    ).toHaveAttribute('href', '/portal/recibos/77777777-7777-4777-8777-777777777777');
  });
});
