import type {
  MetodoPagoDetalle,
  Pago,
  PagoDetalle,
  Poliza,
  RespuestaPaginada,
} from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '@/features/clientes/api';
import { dashboardApi } from '@/features/dashboard/api';
import { polizasApi } from '@/features/polizas/api';
import { recibosApi } from '@/features/recibos/api';
import { useAuthStore } from '@/lib/auth-store';

import { pagosApi } from '../api';
import { ValidarPagoDialog } from '../components/ValidarPagoDialog';
import { PagoDetallePage } from './PagoDetallePage';
import { PagosPage } from './PagosPage';

vi.mock('../api', () => ({
  pagosApi: {
    listar: vi.fn(),
    obtener: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    validar: vi.fn(),
    validarLote: vi.fn(),
    rechazar: vi.fn(),
    descargarComprobante: vi.fn(),
    exportarCsv: vi.fn(),
    listarMetodosActivos: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { listar: vi.fn(), cuotas: vi.fn(), obtener: vi.fn() },
}));
vi.mock('@/features/clientes/api', () => ({ clientesApi: { listar: vi.fn(), obtener: vi.fn() } }));
vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { indicadores: vi.fn() } }));
vi.mock('@/features/recibos/api', () => ({
  recibosApi: {
    reenviarCorreo: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const PAGO_ID = '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e';
const POLIZA_ID = '3f2a1c8e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';
const METODO_ID = '55555555-5555-4555-8555-555555555555';
const RECIBO_ID = '9b2f6c1d-3e4a-4b5c-8d6e-7f8091a2b3c4';

const METODOS: MetodoPagoDetalle[] = [
  {
    id: METODO_ID,
    codigo: 'DEBITO_BANCARIO',
    nombre: 'Débito bancario',
    activo: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const PAGO: Pago = {
  id: PAGO_ID,
  polizaId: POLIZA_ID,
  numeroPoliza: 'POL-0001',
  monto: '120.50',
  fechaPago: '2026-10-20',
  metodo: 'DEBITO_BANCARIO',
  referencia: 'DB-0009',
  estado: 'REGISTRADO',
  tieneComprobante: true,
  comprobanteNombre: 'comprobante.pdf',
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: '2026-10-20T10:00:00.000Z',
};

const PAGO_DETALLE: PagoDetalle = {
  ...PAGO,
  aplicaciones: [],
  recibo: { id: RECIBO_ID, codigo: 'RC-ABCDEF123456', estado: 'ANCLADO' },
};

const POLIZA = {
  id: POLIZA_ID,
  clienteId: '11111111-1111-4111-8111-111111111111',
  aseguradoraId: '22222222-2222-4222-8222-222222222222',
  numero: 'POL-0001',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  primaTotal: '1200.00',
  saldo: '1000.00',
  fechaInicio: '2026-01-01',
  fechaFin: '2027-01-01',
  estado: 'VIGENTE',
  clienteNombre: 'Ana Pérez',
} as unknown as Poliza;

function paginada<T>(items: T[]): RespuestaPaginada<T> {
  return { data: items, meta: { page: 1, pageSize: 8, total: items.length, totalPages: 1 } };
}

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
  vi.mocked(pagosApi.listar).mockResolvedValue(paginada([PAGO]));
  vi.mocked(pagosApi.obtener).mockResolvedValue(PAGO_DETALLE);
  vi.mocked(pagosApi.actualizar).mockResolvedValue({ ...PAGO, monto: '150.00' });
  vi.mocked(pagosApi.descargarComprobante).mockResolvedValue({
    contenido: new Blob(['pdf'], { type: 'application/pdf' }),
    nombre: 'comprobante.pdf',
  });
  vi.mocked(pagosApi.exportarCsv).mockResolvedValue({
    contenido: new Blob(['csv'], { type: 'text/csv' }),
    nombre: 'pagos.csv',
  });
  vi.mocked(pagosApi.listarMetodosActivos).mockResolvedValue(METODOS);
  vi.mocked(polizasApi.obtener).mockResolvedValue(POLIZA);
  vi.mocked(polizasApi.cuotas).mockResolvedValue([
    {
      id: 'c1',
      numero: 1,
      valor: '1000.00',
      valorPagado: '0.00',
      fechaVencimiento: '2099-01-01',
      estado: 'PENDIENTE',
      aplicaciones: [],
    },
  ]);
  vi.mocked(clientesApi.obtener).mockResolvedValue({
    id: POLIZA.clienteId,
    tipoIdentificacion: 'CEDULA',
    identificacion: '1710034065',
    nombres: 'Ana',
    apellidos: 'Pérez',
    email: 'ana@oasis.com',
    telefono: '0999999999',
    activo: true,
  } as never);
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    porValidar: { total: 1, monto: '120.50', antiguos: [] },
  } as never);
  vi.mocked(recibosApi.reenviarCorreo).mockResolvedValue({ correoEnviado: true });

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

describe('Pagos — Ola I3 (HU-72, HU-17, HU-21, HU-74)', () => {
  it('permite editar un pago REGISTRADO desde PagosPage y envía PATCH /pagos/:id', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/pagos']}>
          <PagosPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const botonEditar = await screen.findByTestId(`boton-editar-${PAGO_ID}`);
    fireEvent.click(botonEditar);

    const campoMonto = await screen.findByLabelText(/monto/i);
    fireEvent.change(campoMonto, { target: { value: '150.00' } });

    fireEvent.click(screen.getByTestId('boton-guardar-pago'));

    await waitFor(() =>
      expect(pagosApi.actualizar).toHaveBeenCalledWith(
        PAGO_ID,
        expect.objectContaining({ monto: '150.00', referencia: 'DB-0009' }),
      ),
    );
  });

  it('exporta pagos a CSV pasando los filtros activos', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/pagos?estado=REGISTRADO&desde=2026-10-01']}>
          <PagosPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const botonExportar = await screen.findByRole('button', { name: /exportar csv/i });
    fireEvent.click(botonExportar);

    await waitFor(() =>
      expect(pagosApi.exportarCsv).toHaveBeenCalledWith(
        expect.objectContaining({ estado: 'REGISTRADO', desde: '2026-10-01' }),
      ),
    );
  });

  it('muestra Ver comprobante y Reenviar correo en PagoDetallePage', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/pagos/${PAGO_ID}`]}>
          <Routes>
            <Route path="/pagos/:id" element={<PagoDetallePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const botonComprobante = await screen.findByRole('button', { name: /ver comprobante/i });
    fireEvent.click(botonComprobante);
    await waitFor(() => expect(pagosApi.descargarComprobante).toHaveBeenCalledWith(PAGO_ID));

    const botonReenviar = screen.getByRole('button', { name: /reenviar correo/i });
    fireEvent.click(botonReenviar);
    await waitFor(() => expect(recibosApi.reenviarCorreo).toHaveBeenCalledWith(RECIBO_ID));
    expect(toast.success).toHaveBeenCalled();
  });

  it('muestra Ver comprobante en ValidarPagoDialog cuando tieneComprobante es true', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ValidarPagoDialog
            pago={PAGO}
            abierto
            enCurso={false}
            alCambiarAbierto={vi.fn()}
            alConfirmar={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const boton = await screen.findByRole('button', { name: /ver comprobante/i });
    fireEvent.click(boton);
    await waitFor(() => expect(pagosApi.descargarComprobante).toHaveBeenCalledWith(PAGO_ID));
  });
});
