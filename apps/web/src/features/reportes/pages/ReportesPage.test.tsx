import type {
  Aseguradora,
  CarteraVencidaRespuesta,
  ConciliacionAseguradoraRespuesta,
  RespuestaPaginada,
} from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '@/features/clientes/api';
import { polizasApi } from '@/features/polizas/api';
import { useAuthStore } from '@/lib/auth-store';

import { reportesApi } from '../api';
import { ReportesPage } from './ReportesPage';

vi.mock('../api', () => ({
  reportesApi: {
    conciliacion: vi.fn(),
    descargarConciliacion: vi.fn(),
    carteraVencida: vi.fn(),
    descargarCarteraVencida: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { aseguradoras: vi.fn() },
}));
vi.mock('@/features/clientes/api', () => ({
  clientesApi: { listar: vi.fn(), obtener: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const ASEG_ID = '22222222-2222-4222-8222-222222222222';
const ASEGURADORA: Aseguradora = {
  id: ASEG_ID,
  nombre: 'Aseguradora del Sur C.A.',
  ruc: '1790010937001',
  activo: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const CONCILIACION: ConciliacionAseguradoraRespuesta = {
  aseguradora: { id: ASEG_ID, nombre: 'Aseguradora del Sur C.A.', ruc: '1790010937001' },
  desde: '2026-10-01',
  hasta: '2026-10-31',
  totalPagos: 1,
  montoTotal: '250.00',
  items: [
    {
      pagoId: '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e',
      fechaPago: '2026-10-15',
      numeroPoliza: 'POL-0001',
      clienteNombre: 'Ana Pérez',
      monto: '250.00',
      metodo: 'DEBITO_BANCARIO',
      referencia: 'DB-001',
      codigoRecibo: 'RC-ABCDEF123456',
    },
  ],
};

const CARTERA_VENCIDA: CarteraVencidaRespuesta = {
  generadoEn: '2026-10-20T15:00:00.000Z',
  totalCuotas: 2,
  montoTotalVencido: '350.00',
  porCliente: [
    {
      clienteId: '11111111-1111-4111-8111-111111111111',
      clienteNombre: 'Ana Pérez',
      totalCuotas: 2,
      montoVencido: '350.00',
      maxDiasAtraso: 25,
      cuotas: [],
    },
  ],
  porAseguradora: [
    {
      aseguradoraId: ASEG_ID,
      aseguradoraNombre: 'Aseguradora del Sur C.A.',
      totalCuotas: 2,
      montoVencido: '350.00',
    },
  ],
};

function montar(rol: 'ADMIN' | 'OPERADOR') {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '99999999-9999-4999-8999-999999999999',
      email: `${rol.toLowerCase()}@oasis.com`,
      nombre: rol,
      rol,
      clienteId: null,
    },
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/reportes']}>
        <ReportesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(polizasApi.aseguradoras).mockResolvedValue({
    data: [ASEGURADORA],
    meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
  } as RespuestaPaginada<Aseguradora>);
  vi.mocked(clientesApi.listar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
  vi.mocked(reportesApi.conciliacion).mockResolvedValue(CONCILIACION);
  vi.mocked(reportesApi.descargarConciliacion).mockResolvedValue({
    contenido: new Blob(['csv'], { type: 'text/csv' }),
    nombre: 'conciliacion.csv',
  });
  vi.mocked(reportesApi.carteraVencida).mockResolvedValue(CARTERA_VENCIDA);
  vi.mocked(reportesApi.descargarCarteraVencida).mockResolvedValue({
    contenido: new Blob(['pdf'], { type: 'application/pdf' }),
    nombre: 'cartera-vencida.pdf',
  });
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:mock'),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('ReportesPage (HU-43, HU-44)', () => {
  it('oculta Cartera vencida al OPERADOR y permite consultar y exportar Conciliación', async () => {
    montar('OPERADOR');

    expect(
      await screen.findByRole('heading', { name: /conciliación por aseguradora/i }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /cartera vencida/i })).toBeNull();

    const botonConsultar = screen.getByRole('button', { name: /consultar conciliación/i });
    await waitFor(() => expect(botonConsultar).not.toBeDisabled());
    fireEvent.click(botonConsultar);
    expect(await screen.findByText('POL-0001')).toBeTruthy();
    expect(screen.getAllByText('$250,00').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /descargar csv de conciliación/i }));
    await waitFor(() =>
      expect(reportesApi.descargarConciliacion).toHaveBeenCalledWith(
        expect.objectContaining({ aseguradoraId: ASEG_ID, formato: 'csv' }),
      ),
    );
  });

  it('muestra Cartera vencida solo al ADMIN y permite exportar en PDF', async () => {
    montar('ADMIN');

    expect(await screen.findByRole('heading', { name: /cartera vencida/i })).toBeTruthy();
    expect((await screen.findAllByText('$350,00')).length).toBeGreaterThan(0);
    expect(screen.getByText('Ana Pérez')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /descargar pdf de cartera vencida/i }));
    await waitFor(() =>
      expect(reportesApi.descargarCarteraVencida).toHaveBeenCalledWith(
        expect.objectContaining({ formato: 'pdf' }),
      ),
    );
  });
});
