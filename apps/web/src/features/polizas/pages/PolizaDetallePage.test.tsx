import type { Cuota, Pago, Poliza } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';

import { polizasApi } from '../api';
import { PolizaDetallePage } from './PolizaDetallePage';

vi.mock('../api', () => ({
  polizasApi: { obtener: vi.fn(), cuotas: vi.fn(), documentos: vi.fn(), renovar: vi.fn() },
}));
vi.mock('@/features/pagos/api', () => ({ pagosApi: { listar: vi.fn(), obtener: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const POLIZA_ID = '55555555-5555-4555-8555-555555555555';
const PAGO_ID = '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e';

const POLIZA: Poliza = {
  id: POLIZA_ID,
  numero: 'POL-0001',
  clienteId: '33333333-3333-4333-8333-333333333333',
  aseguradoraId: '44444444-4444-4444-8444-444444444444',
  ramoId: '66666666-6666-4666-8666-666666666666',
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '240.00',
  saldo: '80.00',
  cobertura: 'Daños propios\nRobo total',
  condiciones: 'Deducible del 10 %',
  fechaInicio: '2026-01-01',
  fechaFin: '2026-12-31',
  estado: 'VIGENTE',
  clienteNombre: 'Ana Pérez',
  aseguradoraNombre: 'Seguros Unidos',
  tienePagosValidados: true,
  enMora: false,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};

const CUOTAS: Cuota[] = [
  {
    id: 'c1',
    numero: 1,
    valor: '120.00',
    valorPagado: '120.00',
    fechaVencimiento: '2026-01-01',
    estado: 'PAGADA',
    aplicaciones: [{ pagoId: PAGO_ID, monto: '120.00', fecha: '2026-01-05T15:00:00.000Z' }],
  },
  {
    id: 'c2',
    numero: 2,
    valor: '120.00',
    valorPagado: '40.00',
    fechaVencimiento: '2099-07-01',
    estado: 'PARCIAL',
    aplicaciones: [{ pagoId: PAGO_ID, monto: '40.00', fecha: '2026-01-05T15:00:00.000Z' }],
  },
];

const PAGO: Pago = {
  id: PAGO_ID,
  polizaId: POLIZA_ID,
  numeroPoliza: 'POL-0001',
  monto: '160.00',
  fechaPago: '2026-01-04',
  metodo: 'DEBITO_BANCARIO',
  referencia: 'DB-0009',
  estado: 'VALIDADO',
  createdAt: '2026-01-04T10:00:00.000Z',
  updatedAt: '2026-01-05T15:00:00.000Z',
};

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/polizas/${POLIZA_ID}`]}>
        <Routes>
          <Route path="/polizas/:id" element={<PolizaDetallePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(polizasApi.obtener).mockResolvedValue(POLIZA);
  vi.mocked(polizasApi.cuotas).mockResolvedValue(CUOTAS);
  vi.mocked(polizasApi.documentos).mockResolvedValue([]);
  vi.mocked(pagosApi.listar).mockResolvedValue({
    data: [PAGO],
    meta: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
  });
});

afterEach(cleanup);

describe('PolizaDetallePage (HU-51, HU-36)', () => {
  it('muestra cobertura y condiciones con sus saltos de línea y la vigencia', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Póliza POL-0001' })).toBeInTheDocument();

    const cobertura = screen.getByTestId('cobertura');
    expect(cobertura.textContent).toBe('Daños propios\nRobo total');
    expect(cobertura).toHaveClass('whitespace-pre-line');
    expect(screen.getByTestId('condiciones')).toHaveTextContent('Deducible del 10 %');
    expect(screen.getByText('01/01/2026 – 31/12/2026')).toBeInTheDocument();
    expect(screen.getByText(/Vehículos/)).toBeInTheDocument();
  });

  it('sin cobertura lo dice en lugar de dejar el bloque vacío', async () => {
    vi.mocked(polizasApi.obtener).mockResolvedValue({ ...POLIZA, cobertura: null });
    montar();
    expect(await screen.findByText('Sin cobertura registrada.')).toBeInTheDocument();
  });

  it('muestra bien asegurado, beneficiarios y deducible cuando existen (HU-69)', async () => {
    vi.mocked(polizasApi.obtener).mockResolvedValue({
      ...POLIZA,
      bienAsegurado: 'Vehículo placa PBA-1234',
      beneficiarios: 'María Pérez (100 %)',
      deducible: '10 % mínimo $200',
    });
    montar();

    expect(await screen.findByText('Vehículo placa PBA-1234')).toBeInTheDocument();
    expect(screen.getByText('María Pérez (100 %)')).toBeInTheDocument();
    expect(screen.getByText('10 % mínimo $200')).toBeInTheDocument();
  });

  it('las aplicaciones aparecen bajo su cuota, con su estado', async () => {
    montar();
    const plan = await screen.findByRole('list', { name: 'Plan de cuotas' });
    const [primera, segunda] = within(plan).getAllByRole('listitem', { name: /^Cuota \d/ });

    expect(within(primera).getByText('Pagada')).toHaveAttribute('data-estado', 'PAGADA');
    expect(
      within(primera).getByRole('list', { name: 'Pagos aplicados a la cuota 1' }),
    ).toHaveTextContent(/05\/01\/2026.*\$120,00/);
    expect(within(segunda).getByText('Pago parcial')).toBeInTheDocument();
    expect(
      within(segunda).getByRole('list', { name: 'Pagos aplicados a la cuota 2' }),
    ).toHaveTextContent('$40,00');
  });

  it('resume prima, pagado y saldo con su avance en la cabecera', async () => {
    montar();
    const resumen = await screen.findByTestId('resumen-poliza');

    expect(within(resumen).getByText('$240,00')).toBeInTheDocument();
    expect(await within(resumen).findByText('$160,00')).toBeInTheDocument();
    expect(within(resumen).getByText('$80,00')).toBeInTheDocument();
    expect(
      within(resumen).getByRole('progressbar', { name: 'Pagado de la prima' }),
    ).toHaveAttribute('aria-valuenow', '67');
  });

  it('«Registrar pago» abre el formulario de Pagos con la póliza', async () => {
    montar();

    expect(await screen.findByRole('link', { name: /Registrar pago/ })).toHaveAttribute(
      'href',
      `/pagos?nuevo=1&polizaId=${POLIZA_ID}`,
    );
  });

  it('una póliza no vigente no ofrece registrar pago ni editar, y dice por qué', async () => {
    vi.mocked(polizasApi.obtener).mockResolvedValue({ ...POLIZA, estado: 'CANCELADA' });
    montar();

    expect(await screen.findByText(/no está vigente/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Registrar pago/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('lista los pagos de la póliza', async () => {
    montar();
    expect(await screen.findByText('DB-0009')).toBeInTheDocument();
    expect(pagosApi.listar).toHaveBeenCalledWith(expect.objectContaining({ polizaId: POLIZA_ID }));
  });

  it('un pago de la lista abre su vista rápida con «Abrir pago» (ADR-034)', async () => {
    vi.mocked(pagosApi.obtener).mockResolvedValue({ ...PAGO, aplicaciones: [], recibo: null });
    montar();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Ver el pago del 04/01/2026 por $160,00' }),
    );
    const dialogo = await screen.findByRole('dialog', { name: /Pago del 04\/01\/2026/ });

    expect(within(dialogo).getByRole('link', { name: /Abrir pago/ })).toHaveAttribute(
      'href',
      `/pagos/${PAGO_ID}`,
    );
    expect(pagosApi.obtener).toHaveBeenCalledWith(PAGO_ID);
  });

  it('muestra enlaces recíprocos a la póliza anterior y a la renovación (HU-68)', async () => {
    const ANTERIOR_ID = '11111111-1111-4111-8111-111111111111';
    const RENOVACION_ID = '22222222-2222-4222-8222-222222222222';
    vi.mocked(polizasApi.obtener).mockResolvedValue({
      ...POLIZA,
      polizaAnterior: { id: ANTERIOR_ID, numero: 'POL-2025-00099' },
      renovacion: { id: RENOVACION_ID, numero: 'POL-2027-00001' },
    });
    montar();

    expect(
      await screen.findByRole('link', { name: /Renovación de POL-2025-00099/ }),
    ).toHaveAttribute('href', `/polizas/${ANTERIOR_ID}`);
    expect(screen.getByRole('link', { name: /Renovada por POL-2027-00001/ })).toHaveAttribute(
      'href',
      `/polizas/${RENOVACION_ID}`,
    );
    // Ya tiene renovación: no muestra el botón «Renovar póliza».
    expect(screen.queryByRole('button', { name: /Renovar póliza/ })).not.toBeInTheDocument();
  });

  it('oculta «Renovar póliza» en pólizas canceladas y lo muestra en vencidas sin renovación (HU-68)', async () => {
    vi.mocked(polizasApi.obtener).mockResolvedValueOnce({ ...POLIZA, estado: 'CANCELADA' });
    montar();
    expect(await screen.findByRole('heading', { name: 'Póliza POL-0001' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Renovar póliza/ })).not.toBeInTheDocument();

    cleanup();
    vi.mocked(polizasApi.obtener).mockResolvedValueOnce({ ...POLIZA, estado: 'VENCIDA' });
    montar();
    expect(await screen.findByRole('button', { name: /Renovar póliza/ })).toBeInTheDocument();
  });

  it('abre el modal de renovación con datos precargados, vigencia propuesta y navega a la nueva póliza (HU-68)', async () => {
    const NUEVA_ID = '99999999-9999-4999-8999-999999999999';
    const polizaConDetalles: Poliza = {
      ...POLIZA,
      bienAsegurado: 'Vehículo PBA-1234',
      beneficiarios: 'María Pérez',
      deducible: '10 %',
    };
    const nuevaPoliza: Poliza = {
      ...polizaConDetalles,
      id: NUEVA_ID,
      numero: 'POL-2027-00001',
      fechaInicio: '2027-01-01',
      fechaFin: '2028-01-01',
      polizaAnterior: { id: POLIZA_ID, numero: 'POL-0001' },
    };
    vi.mocked(polizasApi.obtener).mockImplementation(async (id) =>
      id === NUEVA_ID ? nuevaPoliza : polizaConDetalles,
    );
    vi.mocked(polizasApi.renovar).mockResolvedValue(nuevaPoliza);

    montar();
    fireEvent.click(await screen.findByRole('button', { name: /Renovar póliza/ }));

    const dialogo = await screen.findByRole('dialog', { name: 'Renovar póliza POL-0001' });
    expect(within(dialogo).getByLabelText('Prima total')).toHaveValue('240.00');
    expect(within(dialogo).getByLabelText('Fecha de inicio')).toHaveValue('2027-01-01');
    expect(within(dialogo).getByLabelText('Fecha de fin')).toHaveValue('2028-01-01');
    expect(within(dialogo).getByLabelText('Bien o persona asegurada')).toHaveValue(
      'Vehículo PBA-1234',
    );

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar renovación' }));

    expect(
      await screen.findByRole('heading', { name: 'Póliza POL-2027-00001' }),
    ).toBeInTheDocument();
    expect(polizasApi.renovar).toHaveBeenCalledWith(
      POLIZA_ID,
      expect.objectContaining({
        primaTotal: '240.00',
        fechaInicio: '2027-01-01',
        fechaFin: '2028-01-01',
        bienAsegurado: 'Vehículo PBA-1234',
      }),
    );
  });
});
