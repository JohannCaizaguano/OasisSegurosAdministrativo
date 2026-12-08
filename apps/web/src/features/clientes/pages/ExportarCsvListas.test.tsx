import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';
import { polizasApi } from '@/features/polizas/api';
import { PolizasPage } from '@/features/polizas/pages/PolizasPage';

import { clientesApi } from '../api';
import { ClientesPage } from './ClientesPage';

vi.mock('../api', () => ({
  clientesApi: {
    listar: vi.fn(),
    obtener: vi.fn(),
    desactivar: vi.fn(),
    reactivar: vi.fn(),
    exportarCsv: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: {
    listar: vi.fn(),
    obtener: vi.fn(),
    aseguradoras: vi.fn(),
    cambiarEstado: vi.fn(),
    exportarCsv: vi.fn(),
  },
}));
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { indicadores: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(clientesApi.listar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 8, total: 0, totalPages: 0 },
  });
  vi.mocked(clientesApi.exportarCsv).mockResolvedValue({
    contenido: new Blob(['csv'], { type: 'text/csv' }),
    nombre: 'clientes.csv',
  });
  vi.mocked(polizasApi.listar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 8, total: 0, totalPages: 0 },
  });
  vi.mocked(polizasApi.aseguradoras).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
  });
  vi.mocked(polizasApi.exportarCsv).mockResolvedValue({
    contenido: new Blob(['csv'], { type: 'text/csv' }),
    nombre: 'polizas.csv',
  });
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    polizasVigentes: 0,
    enMora: 0,
  } as never);
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:mock'),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Exportar CSV — Clientes y Pólizas (HU-58)', () => {
  it('exporta clientes con los filtros activos', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/clientes?q=Ana']}>
          <ClientesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const boton = await screen.findByRole('button', { name: /exportar csv/i });
    fireEvent.click(boton);

    await waitFor(() =>
      expect(clientesApi.exportarCsv).toHaveBeenCalledWith(
        expect.objectContaining({ estado: 'ACTIVOS', q: 'Ana' }),
      ),
    );
  });

  it('exporta pólizas con los filtros activos', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/polizas?venceEnDias=30']}>
          <PolizasPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const boton = await screen.findByRole('button', { name: /exportar csv/i });
    fireEvent.click(boton);

    await waitFor(() =>
      expect(polizasApi.exportarCsv).toHaveBeenCalledWith(
        expect.objectContaining({ venceEnDias: 30 }),
      ),
    );
  });
});
