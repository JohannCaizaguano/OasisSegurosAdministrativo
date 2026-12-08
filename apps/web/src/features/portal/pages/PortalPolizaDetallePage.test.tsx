import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { portalApi } from '../api';
import { polizaPortalDetalle } from '../test-datos';
import { PortalPolizaDetallePage } from './PortalPolizaDetallePage';

vi.mock('../api', () => ({ portalApi: { poliza: vi.fn(), documentosPoliza: vi.fn() } }));

const ID = '11111111-1111-4111-8111-111111111111';

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/portal/polizas/${ID}`]}>
        <Routes>
          <Route path="/portal/polizas/:id" element={<PortalPolizaDetallePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(portalApi.poliza).mockResolvedValue(polizaPortalDetalle());
  vi.mocked(portalApi.documentosPoliza).mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PortalPolizaDetallePage', () => {
  it('reúne saldo, cobertura, cuotas y el avance de la prima', async () => {
    montar();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Póliza POL-0001' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('Cobertura de vida por $10.000,00.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Cuotas de la póliza POL-0001' })).toBeInTheDocument();
    expect(screen.getByText('Cuota 2')).toBeInTheDocument();
    expect(screen.getByText(/Venció la cuota 2 el 15\/11\/2026/)).toBeInTheDocument();
  });

  it('muestra bien asegurado, beneficiarios y deducible cuando existen (HU-69)', async () => {
    vi.mocked(portalApi.poliza).mockResolvedValue(
      polizaPortalDetalle({
        bienAsegurado: 'Titular: Ana Pérez',
        beneficiarios: 'Carlos Pérez',
        deducible: '$150 por evento',
      }),
    );
    montar();

    expect(await screen.findByText('Titular: Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('Carlos Pérez')).toBeInTheDocument();
    expect(screen.getByText('$150 por evento')).toBeInTheDocument();
  });

  it('un 404 del API muestra «No encontrado» sin datos de la póliza', async () => {
    vi.mocked(portalApi.poliza).mockRejectedValue(
      new ApiError(
        {
          statusCode: 404,
          code: 'NO_ENCONTRADO',
          message: 'No encontrado',
        },
        404,
      ),
    );
    montar();

    expect(await screen.findByText('No encontrado')).toBeInTheDocument();
    expect(screen.queryByText(/POL-0001/)).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
