import type { MiPagoDetalle, PagoCliente } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { portalApi } from '../api';
import { PortalPagoDetallePage } from './PortalPagoDetallePage';
import { PortalPagosPage } from './PortalPagosPage';

vi.mock('../api', () => ({ portalApi: { misPagos: vi.fn(), miPago: vi.fn() } }));

const misPagos = vi.mocked(portalApi.misPagos);
const miPago = vi.mocked(portalApi.miPago);

const ID = '11111111-1111-4111-8111-111111111111';

function pago(cambios: Partial<PagoCliente> = {}): PagoCliente {
  return {
    id: ID,
    polizaId: '22222222-2222-4222-8222-222222222222',
    numeroPoliza: 'POL-0001',
    monto: '120.00',
    fechaPago: '2026-11-20',
    metodo: 'TRANSFERENCIA',
    referencia: 'REF-001',
    estado: 'REGISTRADO',
    createdAt: '2026-11-20T15:00:00.000Z',
    updatedAt: '2026-11-20T15:00:00.000Z',
    recibo: null,
    ...cambios,
  };
}

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PortalPagosPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function montarDetalle() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[`/portal/pagos/${ID}`]}>
        <Routes>
          <Route path="/portal/pagos/:id" element={<PortalPagoDetallePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  misPagos.mockResolvedValue({
    data: [
      pago({
        estado: 'VALIDADO',
        recibo: { id: '33333333-3333-4333-8333-333333333333', codigo: 'RC-0123456789AB' },
      }),
    ],
    meta: { page: 1, pageSize: 8, total: 9, totalPages: 2 },
  });
  miPago.mockResolvedValue({
    ...pago({ estado: 'VALIDADO' }),
    aplicaciones: [{ cuotaNumero: 2, monto: '120.00' }],
    recibo: {
      id: '33333333-3333-4333-8333-333333333333',
      codigo: 'RC-0123456789AB',
      estado: 'ANCLADO',
    },
  } satisfies MiPagoDetalle);
});

afterEach(cleanup);

describe('PortalPagosPage', () => {
  it('lista los pagos con su póliza, monto y estado, y enlaza al detalle', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Mis pagos' });
    expect(within(lista).getByText('POL-0001')).toBeInTheDocument();
    expect(within(lista).getByText('$120,00')).toBeInTheDocument();
    expect(within(lista).getByText('Validado')).toHaveAttribute('data-estado', 'VALIDADO');
    expect(
      within(lista).getByRole('link', { name: /Ver el pago del 20\/11\/2026/ }),
    ).toHaveAttribute('href', `/portal/pagos/${ID}`);
  });

  it('no expone la nota interna del operador', async () => {
    montar();

    await screen.findByRole('list', { name: 'Mis pagos' });
    expect(screen.queryByText(/Nota interna/)).not.toBeInTheDocument();
  });

  it('pagina los pagos de 8 en 8', async () => {
    montar();

    await screen.findByRole('list', { name: 'Mis pagos' });
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 9');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    await vi.waitFor(() => expect(misPagos).toHaveBeenLastCalledWith(2));
  });

  it('avisa cuando el cliente todavía no tiene pagos', async () => {
    misPagos.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 8, total: 0, totalPages: 0 },
    });
    montar();

    expect(await screen.findByText('Sin pagos todavía')).toBeInTheDocument();
  });

  it('muestra el error y deja reintentar', async () => {
    misPagos.mockRejectedValueOnce(
      new ApiError({ statusCode: 500, code: 'ERROR_INTERNO', message: 'Falló el servidor' }, 500),
    );
    montar();

    expect(await screen.findByText('Falló el servidor')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('list', { name: 'Mis pagos' })).toBeInTheDocument();
  });
});

describe('PortalPagoDetallePage', () => {
  it('muestra el seguimiento, las cuotas aplicadas y el recibo, sin la nota interna', async () => {
    montarDetalle();

    expect(
      await screen.findByRole('heading', { level: 1, name: /Pago del 20\/11\/2026/ }),
    ).toBeInTheDocument();
    const seguimiento = screen.getByRole('list', { name: 'Seguimiento del pago' });
    expect(within(seguimiento).getByText('Validado · recibo verificable')).toBeInTheDocument();
    expect(screen.getByText('Cuota 2')).toBeInTheDocument();
    expect(screen.getByText('RC-0123456789AB')).toBeInTheDocument();
    expect(screen.queryByText(/Nota interna/)).not.toBeInTheDocument();
  });

  it('un pago ajeno responde «No encontrado» con la vuelta a la lista', async () => {
    miPago.mockRejectedValue(
      new ApiError({ statusCode: 404, code: 'NO_ENCONTRADO', message: 'No encontrado' }, 404),
    );
    montarDetalle();

    expect(await screen.findByText('No encontrado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument();
  });
});
