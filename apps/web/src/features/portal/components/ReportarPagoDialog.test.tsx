import type { MetodoPagoDetalle, MisPoliza, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';
import { portalApi } from '../api';
import { ReportarPagoDialog } from './ReportarPagoDialog';

vi.mock('../api', () => ({
  portalApi: {
    polizas: vi.fn(),
    reportarPago: vi.fn(),
  },
}));
vi.mock('@/features/pagos/api', () => ({
  pagosApi: {
    listarMetodosActivos: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const POLIZA_ID = '11111111-1111-4111-8111-111111111111';
const METODO_ID = '55555555-5555-4555-8555-555555555555';

const POLIZA: MisPoliza = {
  id: POLIZA_ID,
  numero: 'POL-0001',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  aseguradora: 'Aseguradora del Sur',
  estado: 'VIGENTE',
  enMora: false,
  fechaInicio: '2026-01-01',
  fechaFin: '2027-01-01',
  primaTotal: '500.00',
  pagado: '100.00',
  saldo: '400.00',
  proximaCuota: null,
  cuotaVencida: null,
} as unknown as MisPoliza;

const METODOS: MetodoPagoDetalle[] = [
  {
    id: METODO_ID,
    codigo: 'TRANSFERENCIA',
    nombre: 'Transferencia bancaria',
    activo: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(portalApi.polizas).mockResolvedValue({
    data: [POLIZA],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  } as RespuestaPaginada<MisPoliza>);
  vi.mocked(pagosApi.listarMetodosActivos).mockResolvedValue(METODOS);
  vi.mocked(portalApi.reportarPago).mockResolvedValue({
    id: '99999999-9999-4999-8999-999999999999',
  } as never);
});

afterEach(() => {
  cleanup();
});

describe('ReportarPagoDialog (HU-17)', () => {
  it('envía FormData con comprobante PDF y los campos de reportarPagoClienteSchema', async () => {
    const alCerrar = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ReportarPagoDialog abierto alCambiarAbierto={alCerrar} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const inputMonto = await screen.findByLabelText(/monto/i);
    fireEvent.change(inputMonto, { target: { value: '125.00' } });

    const inputReferencia = screen.getByLabelText(/referencia/i);
    fireEvent.change(inputReferencia, { target: { value: 'TRF-9001' } });

    const archivo = new File(['%PDF-1.4'], 'comprobante.pdf', { type: 'application/pdf' });
    const inputArchivo = screen.getByLabelText(/comprobante/i);
    fireEvent.change(inputArchivo, { target: { files: [archivo] } });

    fireEvent.click(screen.getByRole('button', { name: /reportar pago/i }));

    await waitFor(() => expect(portalApi.reportarPago).toHaveBeenCalledTimes(1));
    const formData = vi.mocked(portalApi.reportarPago).mock.calls[0]?.[0];
    expect(formData).toBeInstanceOf(FormData);
    expect(formData?.get('polizaId')).toBe(POLIZA_ID);
    expect(formData?.get('monto')).toBe('125.00');
    expect(formData?.get('metodoPagoId')).toBe(METODO_ID);
    expect(formData?.get('referencia')).toBe('TRF-9001');
    expect(formData?.get('archivo')).toBeInstanceOf(File);
  });
});
