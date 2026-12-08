import type { Aseguradora, AseguradoraDetalle, Poliza, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';
import { polizasApi } from '@/features/polizas/api';
import { useAuthStore } from '@/lib/auth-store';

import { aseguradorasApi } from '../api';
import { AseguradoraDetallePage } from './AseguradoraDetallePage';
import { AseguradorasPage } from './AseguradorasPage';

vi.mock('../api', () => ({
  aseguradorasApi: {
    listar: vi.fn(),
    obtener: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    desactivar: vi.fn(),
    reactivar: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { listar: vi.fn() },
}));
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { indicadores: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const ASEG_ID = '22222222-2222-4222-8222-222222222222';
const ASEG_ACTIVA: Aseguradora = {
  id: ASEG_ID,
  nombre: 'Aseguradora del Sur C.A.',
  ruc: '1790010937001',
  activo: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const ASEG_DETALLE: AseguradoraDetalle = {
  ...ASEG_ACTIVA,
  activo: true,
  totalPolizas: 5,
  polizasVigentes: 3,
  primaVigenteTotal: '4500.00',
  carteraVencidaTotal: '320.50',
};

const POLIZA = {
  id: '3f2a1c8e-4b5d-4e6f-8a9b-0c1d2e3f4a5b',
  clienteId: '11111111-1111-4111-8111-111111111111',
  clienteNombre: 'Ana Pérez',
  aseguradoraId: ASEG_ID,
  numero: 'POL-0001',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  primaTotal: '1500.00',
  fechaInicio: '2026-01-01',
  fechaFin: '2027-01-01',
  estado: 'VIGENTE',
  enMora: false,
} as unknown as Poliza;

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'admin@oasis.com',
      nombre: 'Admin',
      rol: 'ADMIN',
      clienteId: null,
    },
  });
  vi.mocked(aseguradorasApi.listar).mockResolvedValue({
    data: [ASEG_ACTIVA],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  } as RespuestaPaginada<Aseguradora>);
  vi.mocked(aseguradorasApi.obtener).mockResolvedValue(ASEG_DETALLE);
  vi.mocked(aseguradorasApi.desactivar).mockResolvedValue({ ...ASEG_ACTIVA, activo: false });
  vi.mocked(aseguradorasApi.reactivar).mockResolvedValue(ASEG_ACTIVA);
  vi.mocked(polizasApi.listar).mockResolvedValue({
    data: [POLIZA],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  } as RespuestaPaginada<Poliza>);
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    porAseguradora: [],
  } as never);
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('Aseguradoras — Ola I4 (HU-75, HU-76)', () => {
  it('incluye filtro Incluir inactivas y enlace al detalle en AseguradorasPage', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/aseguradoras']}>
          <AseguradorasPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const enlace = await screen.findByRole('link', { name: /aseguradora del sur/i });
    expect(enlace.getAttribute('href')).toBe(`/aseguradoras/${ASEG_ID}`);

    const checkbox = screen.getByLabelText(/incluir inactivas/i);
    fireEvent.click(checkbox);

    await waitFor(() => expect(aseguradorasApi.listar).toHaveBeenCalledWith('', 1, 8, true));
  });

  it('muestra la ficha de la aseguradora con resumen y sus pólizas en AseguradoraDetallePage', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/aseguradoras/${ASEG_ID}`]}>
          <Routes>
            <Route path="/aseguradoras/:id" element={<AseguradoraDetallePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: /aseguradora del sur/i }),
    ).toBeTruthy();
    expect(screen.getByText('$4.500,00')).toBeTruthy();
    expect(screen.getByText('$320,50')).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'POL-0001' })).toBeTruthy();
    expect(polizasApi.listar).toHaveBeenCalledWith(
      expect.objectContaining({ aseguradoraId: ASEG_ID }),
    );
  });
});
