import type {
  ReciboDetalle,
  ReciboImprimible,
  ReciboResumen,
  RespuestaPaginada,
} from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '@/features/clientes/api';
import { polizasApi } from '@/features/polizas/api';
import { useAuthStore } from '@/lib/auth-store';

import { recibosApi } from '../api';
import { ReciboDetallePage } from './ReciboDetallePage';
import { ReciboImprimiblePage } from './ReciboImprimiblePage';
import { RecibosPage } from './RecibosPage';

vi.mock('../api', () => ({
  recibosApi: {
    listar: vi.fn(),
    obtener: vi.fn(),
    imprimible: vi.fn(),
    miImprimible: vi.fn(),
    descargarPdf: vi.fn(),
    descargarMiPdf: vi.fn(),
    reenviarCorreo: vi.fn(),
    reintentar: vi.fn(),
    anular: vi.fn(),
    ultimoReintento: vi.fn(),
    quienAnulo: vi.fn(),
  },
}));
vi.mock('@/features/verificacion/api', () => ({
  verificacionApi: { verificar: vi.fn() },
}));
vi.mock('@/features/clientes/api', () => ({
  clientesApi: { listar: vi.fn(), obtener: vi.fn() },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { listar: vi.fn(), obtener: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RECIBO_ID = '9b2f6c1d-3e4a-4b5c-8d6e-7f8091a2b3c4';

const RECIBO_RESUMEN: ReciboResumen = {
  id: RECIBO_ID,
  codigo: 'RC-ABCDEF123456',
  estado: 'ANCLADO',
  idOnchain: `0x${'1'.repeat(64)}`,
  hashRecibo: `0x${'2'.repeat(64)}`,
  txHash: `0x${'3'.repeat(64)}`,
  creadoEn: '2026-10-20T12:00:00.000Z',
  enviadoEn: '2026-10-20T12:01:00.000Z',
  ancladoEn: '2026-10-20T12:02:00.000Z',
};

const RECIBO_DETALLE: ReciboDetalle = {
  ...RECIBO_RESUMEN,
  pagoId: '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e',
  numeroPoliza: 'POL-0001',
  blockNumber: '12345',
  gasUsed: '50000',
  effectiveGasPrice: '1000',
  chainId: 31337,
  contractAddress: '0x0000000000000000000000000000000000000001',
  intentos: 1,
  ultimoError: null,
  explorerUrl: null,
  motivoAnulacion: null,
  anuladoEn: null,
};

const IMPRIMIBLE: ReciboImprimible = {
  codigo: 'RC-ABCDEF123456',
  estadoAnclaje: 'ANCLADO',
  emitidoEn: '2026-10-20T12:00:00.000Z',
  ancladoEn: '2026-10-20T12:02:00.000Z',
  explorerUrl: null,
  pago: {
    monto: '100.00',
    fechaPago: '2026-10-20',
    metodo: 'DEBITO_BANCARIO',
    referencia: 'REF-1',
  },
  poliza: { numero: 'POL-0001', ramo: 'Vida', aseguradora: 'Aseguradora del Sur' },
  cliente: { nombre: 'Ana Pérez', identificacionEnmascarada: '******4065' },
};

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'operador@oasis.com',
      nombre: 'Operador',
      rol: 'OPERADOR',
      clienteId: null,
    },
  });
  vi.mocked(recibosApi.listar).mockResolvedValue({
    data: [RECIBO_RESUMEN],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  } as RespuestaPaginada<ReciboResumen>);
  vi.mocked(recibosApi.obtener).mockResolvedValue(RECIBO_DETALLE);
  vi.mocked(recibosApi.imprimible).mockResolvedValue(IMPRIMIBLE);
  vi.mocked(recibosApi.miImprimible).mockResolvedValue(IMPRIMIBLE);
  vi.mocked(recibosApi.descargarPdf).mockResolvedValue({
    contenido: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    nombre: 'recibo-RC-ABCDEF123456.pdf',
  });
  vi.mocked(recibosApi.descargarMiPdf).mockResolvedValue({
    contenido: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    nombre: 'recibo-RC-ABCDEF123456.pdf',
  });
  vi.mocked(recibosApi.reenviarCorreo).mockResolvedValue({ correoEnviado: true });
  vi.mocked(clientesApi.listar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
  vi.mocked(polizasApi.listar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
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

describe('Recibos — Ola I3 (HU-73, HU-74, HU-41)', () => {
  it('filtra recibos por búsqueda q y fechas desde/hasta en RecibosPage', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/recibos']}>
          <RecibosPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const campoBuscar = await screen.findByLabelText(/buscar recibos/i);
    fireEvent.change(campoBuscar, { target: { value: 'RC-ABC' } });

    const campoDesde = screen.getByLabelText(/^desde$/i);
    fireEvent.change(campoDesde, { target: { value: '2026-10-01' } });

    await waitFor(() =>
      expect(recibosApi.listar).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'RC-ABC', desde: '2026-10-01' }),
      ),
    );
  });

  it('permite reenviar correo y descargar PDF desde ReciboDetallePage', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/recibos/${RECIBO_ID}`]}>
          <Routes>
            <Route path="/recibos/:id" element={<ReciboDetallePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const botonReenviar = await screen.findByRole('button', { name: /reenviar correo/i });
    fireEvent.click(botonReenviar);
    await waitFor(() => expect(recibosApi.reenviarCorreo).toHaveBeenCalledWith(RECIBO_ID));
    expect(toast.success).toHaveBeenCalled();

    const botonPdf = screen.getByRole('button', { name: /descargar pdf/i });
    fireEvent.click(botonPdf);
    await waitFor(() => expect(recibosApi.descargarPdf).toHaveBeenCalledWith(RECIBO_ID));
  });

  it('descarga el PDF con /mis-recibos/:id/pdf cuando el usuario es CLIENTE en ReciboImprimiblePage', async () => {
    useAuthStore.setState({
      usuario: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'cliente@oasis.com',
        nombre: 'Ana Pérez',
        rol: 'CLIENTE',
        clienteId: '22222222-2222-4222-8222-222222222222',
      },
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/portal/recibos/${RECIBO_ID}`]}>
          <Routes>
            <Route path="/portal/recibos/:id" element={<ReciboImprimiblePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const botonPdf = await screen.findByRole('button', { name: /descargar pdf/i });
    fireEvent.click(botonPdf);
    await waitFor(() => expect(recibosApi.descargarMiPdf).toHaveBeenCalledWith(RECIBO_ID));
  });
});
