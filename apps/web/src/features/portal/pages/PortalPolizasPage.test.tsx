import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { portalApi } from '../api';
import { polizaPortal } from '../test-datos';
import { PortalPolizasPage } from './PortalPolizasPage';

vi.mock('../api', () => ({ portalApi: { polizas: vi.fn() } }));

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PortalPolizasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(portalApi.polizas).mockResolvedValue({
    data: [polizaPortal()],
    meta: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PortalPolizasPage', () => {
  it('muestra lo pagado de la prima con una barra que expone su porcentaje', async () => {
    montar();

    const barra = await screen.findByRole('progressbar');
    expect(barra).toHaveAttribute('aria-valuenow', '50');
    expect(barra).toHaveAttribute('aria-valuemin', '0');
    expect(barra).toHaveAttribute('aria-valuemax', '100');
    expect(barra).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('Pagado $150,00 de $300,00'),
    );
    expect(screen.getByText(/Pagado/)).toHaveTextContent('Pagado $150,00 de $300,00');
  });

  it('una póliza en mora dice el número y la fecha de la cuota vencida', async () => {
    montar();

    expect(
      await screen.findByText('Venció la cuota 2 el 15/11/2026 · faltan $100,00'),
    ).toBeInTheDocument();
    expect(screen.getByText('En mora')).toHaveAttribute('data-estado', 'EN_MORA');
  });

  it('lleva al detalle de la póliza', async () => {
    montar();

    expect(await screen.findByRole('link', { name: 'Ver póliza POL-0001' })).toHaveAttribute(
      'href',
      '/portal/polizas/11111111-1111-4111-8111-111111111111',
    );
  });

  it('pide la primera página de ocho y pagina en el servidor', async () => {
    vi.mocked(portalApi.polizas).mockResolvedValue({
      data: [polizaPortal()],
      meta: { page: 1, pageSize: 8, total: 12, totalPages: 2 },
    });
    montar();

    expect(await screen.findByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 12');
    expect(portalApi.polizas).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await vi.waitFor(() => expect(portalApi.polizas).toHaveBeenCalledWith(2));
  });
});
