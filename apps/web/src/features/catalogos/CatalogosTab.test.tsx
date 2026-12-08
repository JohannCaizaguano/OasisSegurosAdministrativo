import type { MetodoPagoDetalle, RamoDetalle } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { catalogosApi } from './api';
import { CatalogosTab } from './CatalogosTab';

vi.mock('./api', () => ({
  catalogosApi: {
    listarRamos: vi.fn(),
    crearRamo: vi.fn(),
    actualizarRamo: vi.fn(),
    desactivarRamo: vi.fn(),
    reactivarRamo: vi.fn(),
    listarMetodosPago: vi.fn(),
    crearMetodoPago: vi.fn(),
    actualizarMetodoPago: vi.fn(),
    desactivarMetodoPago: vi.fn(),
    reactivarMetodoPago: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const RAMOS: RamoDetalle[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    codigo: 'VIDA',
    nombre: 'Vida',
    activo: true,
    enUso: true,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    codigo: 'FIANZAS',
    nombre: 'Fianzas',
    activo: false,
    enUso: false,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
];

const METODOS: MetodoPagoDetalle[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    codigo: 'DEBITO_BANCARIO',
    nombre: 'Débito bancario',
    activo: true,
    enUso: true,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    codigo: 'CHEQUE',
    nombre: 'Cheque',
    activo: false,
    enUso: false,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
  },
];

function montar() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CatalogosTab />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(catalogosApi.listarRamos).mockResolvedValue(RAMOS);
  vi.mocked(catalogosApi.listarMetodosPago).mockResolvedValue(METODOS);
});

afterEach(cleanup);

describe('CatalogosTab (HU-46)', () => {
  it('lista ramos y métodos de pago activos e inactivos con su insignia de estado', async () => {
    montar();

    const seccionRamos = screen.getByRole('region', { name: 'Ramos' });
    expect(await within(seccionRamos).findByText('Vida')).toBeInTheDocument();
    expect(within(seccionRamos).getByText('VIDA')).toBeInTheDocument();
    expect(within(seccionRamos).getByText('Fianzas')).toBeInTheDocument();
    expect(within(seccionRamos).getByText('Activo')).toBeInTheDocument();
    expect(within(seccionRamos).getByText('Desactivado')).toBeInTheDocument();

    const seccionMetodos = screen.getByRole('region', { name: 'Métodos de pago' });
    expect(await within(seccionMetodos).findByText('Débito bancario')).toBeInTheDocument();
    expect(within(seccionMetodos).getByText('Cheque')).toBeInTheDocument();
  });

  it('crea un nuevo ramo con código y nombre válidos', async () => {
    vi.mocked(catalogosApi.crearRamo).mockResolvedValue({
      ...RAMOS[0],
      id: '55555555-5555-4555-8555-555555555555',
      codigo: 'HOGAR',
      nombre: 'Hogar',
    });
    montar();
    await screen.findByText('Vida');

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo ramo' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo ramo' });
    fireEvent.change(within(dialogo).getByLabelText('Código'), { target: { value: 'hogar' } });
    fireEvent.change(within(dialogo).getByLabelText('Nombre'), { target: { value: 'Hogar' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(catalogosApi.crearRamo).toHaveBeenCalledWith({
        codigo: 'HOGAR',
        nombre: 'Hogar',
      }),
    );
  });

  it('pinta el error 409 de código duplicado en el campo Código', async () => {
    vi.mocked(catalogosApi.crearRamo).mockRejectedValue(
      new ApiError(
        {
          statusCode: 409,
          code: 'CONFLICTO',
          message: 'Ya existe un ramo con ese código',
          details: { campo: 'codigo', motivo: 'CODIGO_DUPLICADO' },
        },
        409,
      ),
    );
    montar();
    await screen.findByText('Vida');

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo ramo' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo ramo' });
    fireEvent.change(within(dialogo).getByLabelText('Código'), { target: { value: 'VIDA' } });
    fireEvent.change(within(dialogo).getByLabelText('Nombre'), { target: { value: 'Vida 2' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await within(dialogo).findByText('Ya existe un ramo con ese código')).toHaveAttribute(
      'role',
      'alert',
    );
    expect(within(dialogo).getByLabelText('Código')).toHaveAttribute('aria-invalid', 'true');
  });

  it('edita el nombre de un ramo existente', async () => {
    vi.mocked(catalogosApi.actualizarRamo).mockResolvedValue({ ...RAMOS[0], nombre: 'Vida total' });
    montar();
    await screen.findByText('Vida');

    fireEvent.click(screen.getByRole('button', { name: 'Editar Vida' }));
    const dialogo = screen.getByRole('dialog', { name: 'Editar ramo' });
    fireEvent.change(within(dialogo).getByLabelText('Nombre'), { target: { value: 'Vida total' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(catalogosApi.actualizarRamo).toHaveBeenCalledWith(RAMOS[0].id, {
        nombre: 'Vida total',
      }),
    );
  });

  it('pide confirmación accesible antes de desactivar un ramo y permite reactivar uno inactivo', async () => {
    vi.mocked(catalogosApi.desactivarRamo).mockResolvedValue({ ...RAMOS[0], activo: false });
    vi.mocked(catalogosApi.reactivarRamo).mockResolvedValue({ ...RAMOS[1], activo: true });
    montar();
    await screen.findByText('Vida');

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar Vida' }));
    const confirmacion = screen.getByRole('alertdialog', { name: /Desactivar ramo/ });
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Desactivar' }));

    await waitFor(() => expect(catalogosApi.desactivarRamo).toHaveBeenCalledWith(RAMOS[0].id));

    fireEvent.click(screen.getByRole('button', { name: 'Reactivar Fianzas' }));
    await waitFor(() => expect(catalogosApi.reactivarRamo).toHaveBeenCalledWith(RAMOS[1].id));
  });

  it('permite crear, desactivar y reactivar métodos de pago', async () => {
    vi.mocked(catalogosApi.crearMetodoPago).mockResolvedValue({
      ...METODOS[0],
      id: '66666666-6666-4666-8666-666666666666',
      codigo: 'EFECTIVO',
      nombre: 'Efectivo',
    });
    vi.mocked(catalogosApi.desactivarMetodoPago).mockResolvedValue({
      ...METODOS[0],
      activo: false,
    });
    vi.mocked(catalogosApi.reactivarMetodoPago).mockResolvedValue({ ...METODOS[1], activo: true });
    montar();
    await screen.findByText('Débito bancario');

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo método de pago' }));
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo método de pago' });
    fireEvent.change(within(dialogo).getByLabelText('Código'), { target: { value: 'EFECTIVO' } });
    fireEvent.change(within(dialogo).getByLabelText('Nombre'), { target: { value: 'Efectivo' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(catalogosApi.crearMetodoPago).toHaveBeenCalledWith({
        codigo: 'EFECTIVO',
        nombre: 'Efectivo',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar Débito bancario' }));
    const confirmacion = screen.getByRole('alertdialog', { name: /Desactivar método de pago/ });
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Desactivar' }));

    await waitFor(() =>
      expect(catalogosApi.desactivarMetodoPago).toHaveBeenCalledWith(METODOS[0].id),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reactivar Cheque' }));
    await waitFor(() =>
      expect(catalogosApi.reactivarMetodoPago).toHaveBeenCalledWith(METODOS[1].id),
    );
  });
});
