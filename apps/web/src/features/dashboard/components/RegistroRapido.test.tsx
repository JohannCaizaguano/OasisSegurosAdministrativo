import type { Cuota, Pago, Poliza } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';
import { polizasApi } from '@/features/polizas/api';

import { RegistroRapido } from './RegistroRapido';

vi.mock('@/features/pagos/api', () => ({
  pagosApi: { crear: vi.fn(), listar: vi.fn(), obtener: vi.fn() },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { listar: vi.fn(), obtener: vi.fn(), cuotas: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const POLIZA_ID = '55555555-5555-4555-8555-555555555555';

const POLIZA = {
  id: POLIZA_ID,
  numero: 'POL-0001',
  clienteId: '33333333-3333-4333-8333-333333333333',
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
  tienePagosValidados: false,
  enMora: false,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
} as Poliza;

const CUOTAS: Cuota[] = [
  {
    id: 'c1',
    numero: 1,
    valor: '120.00',
    valorPagado: '120.00',
    fechaVencimiento: '2026-11-01',
    estado: 'PAGADA',
    aplicaciones: [],
  },
  {
    id: 'c2',
    numero: 2,
    valor: '120.00',
    valorPagado: '0.00',
    fechaVencimiento: '2026-12-01',
    estado: 'PENDIENTE',
    aplicaciones: [],
  },
];

let cliente: QueryClient;

function montar() {
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <RegistroRapido />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function elegirPoliza() {
  const combobox = screen.getByRole('combobox', { name: 'Póliza' });
  fireEvent.focus(combobox);
  fireEvent.change(combobox, { target: { value: 'POL' } });
  fireEvent.click(await screen.findByRole('option', { name: /POL-0001/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(polizasApi.listar).mockResolvedValue({
    data: [POLIZA],
    meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
  });
  vi.mocked(polizasApi.cuotas).mockResolvedValue(CUOTAS);
  vi.mocked(pagosApi.crear).mockResolvedValue({ id: 'p1' } as Pago);
});

afterEach(cleanup);

describe('RegistroRapido (DESIGN.md §Registro rápido)', () => {
  it('al elegir la póliza muestra la próxima cuota y propone su pendiente como monto', async () => {
    montar();
    await elegirPoliza();

    expect(await screen.findByText('Cuota 2 · 01/12/2026')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Monto')).toHaveValue('120.00'));
  });

  it('un monto que supera el saldo muestra el error junto al campo y no registra', async () => {
    montar();
    await elegirPoliza();
    await waitFor(() => expect(screen.getByLabelText('Monto')).toHaveValue('120.00'));

    fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '500.00' } });
    fireEvent.change(screen.getByLabelText('Referencia'), { target: { value: 'TR-0001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pago' }));

    expect(await screen.findByText('Supera el saldo pendiente ($120,00).')).toHaveAttribute(
      'role',
      'alert',
    );
    expect(pagosApi.crear).not.toHaveBeenCalled();
  });

  it('registra el pago, avisa que queda por validar y refresca los indicadores y los pagos', async () => {
    montar();
    const invalidar = vi.spyOn(cliente, 'invalidateQueries');
    await elegirPoliza();
    await waitFor(() => expect(screen.getByLabelText('Monto')).toHaveValue('120.00'));

    fireEvent.change(screen.getByLabelText('Referencia'), { target: { value: 'TR-0001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pago' }));

    await waitFor(() =>
      expect(pagosApi.crear).toHaveBeenCalledWith(
        expect.objectContaining({
          polizaId: POLIZA_ID,
          monto: '120.00',
          referencia: 'TR-0001',
          metodo: 'DEBITO_BANCARIO',
        }),
      ),
    );
    expect(toast.success).toHaveBeenCalledWith('Pago registrado. Queda por validar.');
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['pagos'] });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['indicadores'] });
  });

  it('enlaza el formulario completo con comprobante', () => {
    montar();
    expect(
      screen.getByRole('link', { name: 'Formulario completo con comprobante' }),
    ).toHaveAttribute('href', '/pagos?nuevo=1');
  });
});
