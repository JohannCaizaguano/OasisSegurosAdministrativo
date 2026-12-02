import type { Cliente, Pago, Poliza } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';
import { polizasApi } from '@/features/polizas/api';

import { clientesApi } from '../api';
import { ClienteDetallePage } from './ClienteDetallePage';

vi.mock('../api', () => ({ clientesApi: { obtener: vi.fn() } }));
vi.mock('@/features/polizas/api', () => ({ polizasApi: { listar: vi.fn() } }));
vi.mock('@/features/pagos/api', () => ({ pagosApi: { listar: vi.fn(), obtener: vi.fn() } }));

const CLIENTE: Cliente = {
  id: '55555555-5555-5555-5555-555555555555',
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Luis',
  apellidos: 'Mora',
  email: 'luis@example.com',
  telefono: '0999999999',
  activo: true,
  tienePolizas: true,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const POLIZA: Poliza = {
  id: '66666666-6666-6666-6666-666666666666',
  numero: 'VEH-2026-0001',
  clienteId: CLIENTE.id,
  aseguradoraId: '77777777-7777-7777-7777-777777777777',
  ramoId: '88888888-8888-8888-8888-888888888888',
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  cobertura: null,
  condiciones: null,
  fechaInicio: '2026-01-01',
  fechaFin: '2099-12-31',
  estado: 'VIGENTE',
  clienteNombre: 'Luis Mora',
  aseguradoraNombre: 'Seguros Unidos',
  tienePagosValidados: false,
  enMora: true,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const PAGO: Pago = {
  id: '99999999-9999-9999-9999-999999999999',
  polizaId: POLIZA.id,
  numeroPoliza: POLIZA.numero,
  monto: '120.00',
  fechaPago: '2026-11-05',
  metodo: 'TRANSFERENCIA',
  referencia: 'TR-0001',
  estado: 'REGISTRADO',
  createdAt: '2026-11-05T12:00:00.000Z',
  updatedAt: '2026-11-05T12:00:00.000Z',
};

const meta = (total: number) => ({ page: 1, pageSize: 50, total, totalPages: 1 });

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[`/clientes/${CLIENTE.id}`]}>
        <Routes>
          <Route path="/clientes/:id" element={<ClienteDetallePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(clientesApi.obtener).mockResolvedValue(CLIENTE);
  vi.mocked(polizasApi.listar).mockResolvedValue({ data: [POLIZA], meta: meta(1) });
  vi.mocked(pagosApi.listar).mockResolvedValue({ data: [PAGO], meta: meta(1) });
  vi.mocked(pagosApi.obtener).mockResolvedValue({
    ...PAGO,
    aplicaciones: [],
    recibo: null,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ClienteDetallePage', () => {
  it('reúne identidad, cartera, pólizas, pagos y contacto del cliente', async () => {
    montar();

    expect(await screen.findByRole('heading', { name: 'Luis Mora' })).toBeInTheDocument();
    expect(screen.getAllByText('1710034065').length).toBeGreaterThan(0);

    const polizas = await screen.findByRole('list', { name: 'Pólizas del cliente' });
    expect(
      within(polizas).getByRole('button', { name: 'Ver la póliza VEH-2026-0001' }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText('$1.500,50')).length).toBeGreaterThan(0);

    const pagos = await screen.findByRole('list', { name: 'Pagos del cliente' });
    expect(within(pagos).getByText('TR-0001')).toBeInTheDocument();
    expect(pagosApi.listar).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: CLIENTE.id }),
    );

    expect(screen.getByRole('link', { name: 'luis@example.com' })).toHaveAttribute(
      'href',
      'mailto:luis@example.com',
    );
  });

  it('la póliza abre su vista rápida con «Abrir póliza» a su página', async () => {
    montar();

    fireEvent.click(await screen.findByRole('button', { name: 'Ver la póliza VEH-2026-0001' }));
    const dialogo = await screen.findByRole('dialog', { name: /VEH-2026-0001/ });
    expect(within(dialogo).getByRole('link', { name: /Abrir póliza/ })).toHaveAttribute(
      'href',
      `/polizas/${POLIZA.id}`,
    );
  });

  it('el pago abre su vista rápida con «Abrir pago» a su página', async () => {
    montar();

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Ver el pago del 05/11/2026 por $120,00`,
      }),
    );
    const dialogo = await screen.findByRole('dialog', { name: /Pago del 05\/11\/2026/ });
    expect(within(dialogo).getByRole('link', { name: /Abrir pago/ })).toHaveAttribute(
      'href',
      `/pagos/${PAGO.id}`,
    );
    expect(within(dialogo).queryByRole('link', { name: /Abrir recibo/ })).not.toBeInTheDocument();
  });

  it('si el pago tiene recibo, la vista rápida ofrece «Abrir recibo»', async () => {
    vi.mocked(pagosApi.obtener).mockResolvedValue({
      ...PAGO,
      estado: 'VALIDADO',
      aplicaciones: [],
      recibo: {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        codigo: 'RC-0A1B2C3D4E5F',
        estado: 'ANCLADO',
      },
    });
    montar();

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Ver el pago del 05/11/2026 por $120,00`,
      }),
    );
    const dialogo = await screen.findByRole('dialog', { name: /Pago del 05\/11\/2026/ });
    expect(await within(dialogo).findByRole('link', { name: /Abrir recibo/ })).toHaveAttribute(
      'href',
      '/recibos/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    );
  });
});
