import type { FilaCartera, GestionCobranza, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';
import { polizasApi } from '@/features/polizas/api';

import { carteraApi } from '../api';
import { CarteraPage } from './CarteraPage';

vi.mock('../api', () => ({
  carteraApi: {
    listar: vi.fn(),
    exportarCsv: vi.fn(),
    listarGestiones: vi.fn(),
    crearGestion: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { aseguradoras: vi.fn() },
}));
vi.mock('@/features/clientes/api', () => ({
  clientesApi: { listar: vi.fn(), obtener: vi.fn() },
}));
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { indicadores: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const CUOTA_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FILA: FilaCartera = {
  cuotaId: CUOTA_ID,
  numero: 2,
  valor: '200.00',
  pendiente: '200.00',
  fechaVencimiento: '2026-10-01',
  diasAtraso: 15,
  estado: 'VENCIDA',
  poliza: {
    id: '3f2a1c8e-4b5d-4e6f-8a9b-0c1d2e3f4a5b',
    numero: 'POL-0001',
    ramo: 'Vida',
    ramoCodigo: 'VIDA',
    aseguradora: 'Aseguradora del Sur',
  },
  cliente: { id: '11111111-1111-4111-8111-111111111111', nombre: 'Ana Pérez' },
};

const GESTION: GestionCobranza = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  cuotaId: CUOTA_ID,
  contactado: true,
  nota: 'Cliente confirmó pago el viernes',
  promesaPagoFecha: '2026-10-25',
  registradoPorId: '99999999-9999-4999-8999-999999999999',
  registradoPorNombre: 'Operador',
  creadoEn: '2026-10-20T14:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(carteraApi.listar).mockResolvedValue({
    data: [FILA],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  } as RespuestaPaginada<FilaCartera>);
  vi.mocked(carteraApi.exportarCsv).mockResolvedValue({
    contenido: new Blob(['csv'], { type: 'text/csv' }),
    nombre: 'cartera.csv',
  });
  vi.mocked(carteraApi.listarGestiones).mockResolvedValue([GESTION]);
  vi.mocked(carteraApi.crearGestion).mockResolvedValue(GESTION);
  vi.mocked(polizasApi.aseguradoras).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
  });
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    cartera: { vencida: '200.00', porVencer: '0.00' },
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

describe('Cartera — Ola I4 (HU-86, HU-77, HU-58)', () => {
  it('permite exportar CSV con los filtros activos y configurar orden y filas por página', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cartera?vista=VENCIDAS&orden=atrasoDesc&pageSize=20']}>
          <CarteraPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(carteraApi.listar).toHaveBeenCalledWith(
        expect.objectContaining({ vista: 'VENCIDAS', orden: 'atrasoDesc', pageSize: 20 }),
      ),
    );

    const botonExportar = await screen.findByRole('button', { name: /exportar csv/i });
    fireEvent.click(botonExportar);

    await waitFor(() =>
      expect(carteraApi.exportarCsv).toHaveBeenCalledWith(
        expect.objectContaining({ vista: 'VENCIDAS', orden: 'atrasoDesc' }),
      ),
    );
  });

  it('abre el diálogo de seguimiento de cobranza, lista gestiones y registra una nueva', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cartera']}>
          <CarteraPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const botonSeguimiento = await screen.findByRole('button', { name: /seguimiento/i });
    fireEvent.click(botonSeguimiento);

    expect(await screen.findByText('Cliente confirmó pago el viernes')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/nota de gestión/i), {
      target: { value: 'Se envió recordatorio por WhatsApp' },
    });
    fireEvent.change(screen.getByLabelText(/fecha de promesa de pago/i), {
      target: { value: '2026-10-30' },
    });
    fireEvent.click(screen.getByRole('button', { name: /registrar gestión/i }));

    await waitFor(() =>
      expect(carteraApi.crearGestion).toHaveBeenCalledWith(
        CUOTA_ID,
        expect.objectContaining({
          contactado: true,
          nota: 'Se envió recordatorio por WhatsApp',
          promesaPagoFecha: '2026-10-30',
        }),
      ),
    );
  });
});
