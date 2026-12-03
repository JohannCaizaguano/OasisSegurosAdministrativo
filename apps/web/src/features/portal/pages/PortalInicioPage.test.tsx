import type { IndicadoresCliente, PagoCliente } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';
import { useAuthStore } from '@/lib/auth-store';

import { PortalInicioPage } from './PortalInicioPage';

vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { misIndicadores: vi.fn(), misPagos: vi.fn() },
}));

const INDICADORES: IndicadoresCliente = {
  polizas: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      numero: 'POL-0001',
      ramo: 'Vida',
      ramoCodigo: 'VIDA',
      aseguradora: 'Aseguradora del Pacífico C.A.',
      estado: 'VIGENTE',
      enMora: true,
      fechaInicio: '2026-01-01',
      fechaFin: '2027-01-01',
      primaTotal: '300.00',
      pagado: '100.00',
      cuotas: [
        {
          numero: 1,
          fechaVencimiento: '2026-10-01',
          valor: '100.00',
          pendiente: '100.00',
          estado: 'VENCIDA',
        },
      ],
    },
  ],
  pagosPorMes: Array.from({ length: 12 }, (_, i) => ({
    mes: `2026-${String(i + 1).padStart(2, '0')}`,
    monto: '0.00',
    pagos: 0,
  })),
};

const PAGO: PagoCliente = {
  id: '22222222-2222-4222-8222-222222222222',
  polizaId: '11111111-1111-4111-8111-111111111111',
  numeroPoliza: 'POL-0001',
  monto: '100.00',
  fechaPago: '2026-12-01',
  metodo: 'TRANSFERENCIA',
  referencia: 'TR-0001',
  estado: 'REGISTRADO',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  recibo: null,
};

function montar() {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'cliente@oasis.com',
      nombre: 'Ana Pérez',
      rol: 'CLIENTE',
      clienteId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    },
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PortalInicioPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(dashboardApi.misIndicadores).mockResolvedValue(INDICADORES);
  vi.mocked(dashboardApi.misPagos).mockResolvedValue({
    data: [PAGO],
    meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('PortalInicioPage', () => {
  it('abre con la cuota vencida por delante del pago en validación', async () => {
    montar();

    const heroe = await screen.findByTestId('heroe-portal');
    expect(heroe).toHaveAttribute('data-urgente', 'VENCIDA');
    expect(screen.getByRole('heading', { level: 1, name: 'Hola, Ana Pérez' })).toBeInTheDocument();
  });
});
