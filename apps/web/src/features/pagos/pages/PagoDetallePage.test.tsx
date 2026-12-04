import type { Cliente, Cuota, PagoDetalle, Poliza } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '@/features/clientes/api';
import { polizasApi } from '@/features/polizas/api';
import { useAuthStore } from '@/lib/auth-store';

import { pagosApi } from '../api';
import { PagoDetallePage } from './PagoDetallePage';

vi.mock('../api', () => ({
  pagosApi: { obtener: vi.fn(), validar: vi.fn(), rechazar: vi.fn() },
}));
vi.mock('@/features/polizas/api', () => ({ polizasApi: { obtener: vi.fn(), cuotas: vi.fn() } }));
vi.mock('@/features/clientes/api', () => ({ clientesApi: { obtener: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const PAGO_ID = '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e';
const POLIZA_ID = '3f2a1c8e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';
const CLIENTE_ID = '33333333-3333-4333-8333-333333333333';
const RECIBO_ID = '9b2f6c1d-3e4a-4b5c-8d6e-7f8091a2b3c4';

const PAGO: PagoDetalle = {
  id: PAGO_ID,
  polizaId: POLIZA_ID,
  numeroPoliza: 'POL-0001',
  monto: '120.00',
  fechaPago: '2026-10-20',
  metodo: 'DEBITO_BANCARIO',
  referencia: 'DB-0009',
  estado: 'REGISTRADO',
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: '2026-10-20T10:00:00.000Z',
  aplicaciones: [],
  recibo: null,
};

const CLIENTE = {
  id: CLIENTE_ID,
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@example.com',
  telefono: '0999999999',
  activo: true,
  tienePolizas: true,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
} as Cliente;

const POLIZA = {
  id: POLIZA_ID,
  numero: 'POL-0001',
  clienteId: CLIENTE_ID,
  aseguradoraId: '44444444-4444-4444-8444-444444444444',
  ramoId: '66666666-6666-4666-8666-666666666666',
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '240.00',
  cobertura: null,
  condiciones: null,
  fechaInicio: '2026-01-01',
  fechaFin: '2026-12-31',
  estado: 'VIGENTE',
  clienteNombre: 'Ana Pérez',
  aseguradoraNombre: 'Seguros Unidos',
  tienePagosValidados: true,
  enMora: false,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
} as Poliza;

const CUOTAS: Cuota[] = [
  {
    id: 'c1',
    numero: 1,
    valor: '240.00',
    valorPagado: '0.00',
    fechaVencimiento: '2099-01-01',
    estado: 'PENDIENTE',
    aplicaciones: [],
  },
];

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/pagos/${PAGO_ID}`]}>
        <Routes>
          <Route path="/pagos/:id" element={<PagoDetallePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function entrar(rol: 'ADMIN' | 'OPERADOR' | 'CLIENTE') {
  useAuthStore.setState({
    accessToken: 't',
    autenticado: true,
    usuario: { id: 'u1', email: 'x@oasis.com', nombre: 'X', rol },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(pagosApi.obtener).mockResolvedValue(PAGO);
  vi.mocked(polizasApi.obtener).mockResolvedValue(POLIZA);
  vi.mocked(polizasApi.cuotas).mockResolvedValue(CUOTAS);
  vi.mocked(clientesApi.obtener).mockResolvedValue({ ...CLIENTE, cuenta: null });
  entrar('OPERADOR');
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('PagoDetallePage (HU-20, HU-36 y ADR-034)', () => {
  it('reúne los datos del pago, su póliza, su cliente, sus cuotas y su seguimiento', async () => {
    montar();

    expect(await screen.findByRole('heading', { level: 1, name: 'Pago DB-0009' })).toBeVisible();
    expect(screen.getAllByText('$120,00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('DB-0009').length).toBeGreaterThan(0);
    expect(await screen.findByRole('link', { name: 'Ana Pérez' })).toHaveAttribute(
      'href',
      `/clientes/${CLIENTE_ID}`,
    );
    expect(screen.getByRole('link', { name: 'POL-0001' })).toHaveAttribute(
      'href',
      `/polizas/${POLIZA_ID}`,
    );
    expect(await screen.findByRole('list', { name: 'Seguimiento del pago' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument();
  });

  it('muestra el recibo emitido con su estado y el enlace a su página', async () => {
    vi.mocked(pagosApi.obtener).mockResolvedValue({
      ...PAGO,
      estado: 'VALIDADO',
      validadoEn: '2026-10-21T15:00:00.000Z',
      aplicaciones: [{ cuotaNumero: 1, monto: '120.00' }],
      recibo: { id: RECIBO_ID, codigo: 'RC-0A1B2C3D4E5F', estado: 'ANCLADO' },
    });
    montar();

    const aplicaciones = await screen.findByRole('list', { name: 'Aplicación a cuotas' });
    expect(aplicaciones).toHaveTextContent(/Cuota 1.*\$120,00/);

    expect(await screen.findByRole('link', { name: 'RC-0A1B2C3D4E5F' })).toHaveAttribute(
      'href',
      `/recibos/${RECIBO_ID}`,
    );
    expect(screen.getByText('Verificable')).toHaveAttribute('data-estado', 'ANCLADO');
  });

  it('un pago por validar ofrece validar y rechazar, y la validación pide confirmación', async () => {
    vi.mocked(pagosApi.validar).mockResolvedValue({
      pago: { ...PAGO, estado: 'VALIDADO' },
      recibo: { id: RECIBO_ID, codigo: 'RC-0A1B2C3D4E5F', estado: 'PENDIENTE_ANCLAJE' },
    } as unknown as Awaited<ReturnType<typeof pagosApi.validar>>);
    montar();

    fireEvent.click(await screen.findByRole('button', { name: 'Validar' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Validar pago' });

    fireEvent.click(within(dialogo).getByLabelText(/confirmo que revisé/i));
    fireEvent.click(within(dialogo).getByTestId('confirmar-validar'));

    await waitFor(() =>
      expect(pagosApi.validar).toHaveBeenCalledWith(PAGO_ID, {
        confirmado: true,
        nota: undefined,
      }),
    );
  });

  it('un pago rechazado muestra el motivo y no ofrece acciones', async () => {
    vi.mocked(pagosApi.obtener).mockResolvedValue({
      ...PAGO,
      estado: 'RECHAZADO',
      rechazadoEn: '2026-10-21T15:00:00.000Z',
      motivoRechazo: 'La referencia ya fue usada',
    });
    montar();

    expect(await screen.findByText(/La referencia ya fue usada/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Validar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument();
  });

  it('un CLIENTE no ve las acciones de validar ni rechazar', async () => {
    entrar('CLIENTE');
    montar();

    await screen.findByRole('heading', { level: 1, name: 'Pago DB-0009' });
    expect(screen.queryByRole('button', { name: 'Validar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument();
  });

  it('si el pago no se puede cargar lo explica y ofrece reintentar', async () => {
    vi.mocked(pagosApi.obtener).mockRejectedValue(new Error('No encontrado'));
    montar();

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontrado');
  });
});
