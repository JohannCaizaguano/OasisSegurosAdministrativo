import type { SaldoOperadora } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '../api';
import { SaludAnclaje } from './SaludAnclaje';

vi.mock('../api', () => ({
  dashboardApi: { saldoOperadora: vi.fn() },
}));

const saldo = vi.mocked(dashboardApi.saldoOperadora);

function conProveedores(nodo: React.ReactNode) {
  return (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>{nodo}</MemoryRouter>
    </QueryClientProvider>
  );
}

function conSaldo(respuesta: SaldoOperadora) {
  saldo.mockResolvedValue(respuesta);
  render(conProveedores(<SaludAnclaje />));
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('SaludAnclaje (HU-42)', () => {
  it('muestra el saldo en POL y el umbral', async () => {
    conSaldo({
      disponible: true,
      pol: '9999.9987',
      umbralPol: '0.5',
      bajoUmbral: false,
      actualizadoEn: '2026-10-24T15:00:00.000Z',
    });

    expect(await screen.findByTestId('saldo-operadora')).toHaveTextContent('9.999,9987 POL');
    expect(screen.getByText(/Umbral 0,5 POL/)).toBeInTheDocument();
    expect(screen.queryByText(/Saldo bajo/)).not.toBeInTheDocument();
  });

  it('bajo el umbral avisa con texto e icono, no solo con color', async () => {
    conSaldo({
      disponible: true,
      pol: '0.4',
      umbralPol: '0.5',
      bajoUmbral: true,
      actualizadoEn: '2026-10-24T15:00:00.000Z',
    });

    const aviso = await screen.findByText('Saldo bajo: recargue la cuenta operadora');
    expect(aviso.closest('[role="alert"]')).not.toBeNull();
    expect(aviso.closest('[role="alert"]')?.querySelector('svg')).not.toBeNull();
  });

  it('sin datos del worker muestra el estado vacío', async () => {
    conSaldo({ disponible: false });

    expect(await screen.findByText('Sin datos del saldo')).toBeInTheDocument();
  });
});
