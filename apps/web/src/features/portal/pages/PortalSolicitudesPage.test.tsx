import type { SolicitudTitular } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { portalApi } from '../api';
import { PortalSolicitudesPage } from './PortalSolicitudesPage';

vi.mock('../api', () => ({ portalApi: { misSolicitudes: vi.fn(), crearMiSolicitud: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const misSolicitudes = vi.mocked(portalApi.misSolicitudes);
const crearMiSolicitud = vi.mocked(portalApi.crearMiSolicitud);

const SOLICITUD: SolicitudTitular = {
  id: '11111111-1111-4111-8111-111111111111',
  clienteId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  clienteNombre: 'Ana Pérez',
  tipo: 'ACCESO',
  recibidaEn: '2026-12-01T15:00:00.000Z',
  venceEn: '2026-12-11T15:00:00.000Z',
  estado: 'PENDIENTE',
  resueltaEn: null,
  resueltaPorId: null,
  detalleCliente: 'Quiero una copia de mis pólizas',
  nota: null,
  porVencer: false,
};

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PortalSolicitudesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  misSolicitudes.mockResolvedValue({
    data: [SOLICITUD],
    meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
  });
  crearMiSolicitud.mockResolvedValue(SOLICITUD);
});

afterEach(cleanup);

describe('PortalSolicitudesPage', () => {
  it('lista las solicitudes propias con su tipo, estado y plazo', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Mis solicitudes de datos' });
    expect(within(lista).getByText('Acceso a sus datos')).toBeInTheDocument();
    expect(within(lista).getByText('Por resolver')).toHaveAttribute('data-estado', 'PENDIENTE');
    expect(within(lista).getByText(/vence el/)).toBeInTheDocument();
  });

  it('muestra lo que pidió el cliente sin confundirlo con la respuesta del personal', async () => {
    misSolicitudes.mockResolvedValue({
      data: [{ ...SOLICITUD, nota: 'Se envió la copia por correo.' }],
      meta: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
    });
    montar();

    const lista = await screen.findByRole('list', { name: 'Mis solicitudes de datos' });
    expect(within(lista).getByText(/Quiero una copia de mis pólizas/)).toBeInTheDocument();
    expect(within(lista).getByText(/Se envió la copia por correo/)).toBeInTheDocument();
  });

  it('avisa cuando todavía no hay solicitudes', async () => {
    misSolicitudes.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 8, total: 0, totalPages: 0 },
    });
    montar();

    expect(await screen.findByText('Sin solicitudes todavía')).toBeInTheDocument();
  });

  it('envía una solicitud con su tipo y detalle y vacía el formulario', async () => {
    montar();

    fireEvent.click(screen.getByRole('radio', { name: /Rectificación/ }));
    fireEvent.change(screen.getByLabelText('Detalle (opcional)'), {
      target: { value: 'Mi teléfono está desactualizado' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    await waitFor(() =>
      expect(crearMiSolicitud).toHaveBeenCalledWith({
        tipo: 'RECTIFICACION',
        detalle: 'Mi teléfono está desactualizado',
      }),
    );
    await waitFor(() => expect(screen.getByLabelText('Detalle (opcional)')).toHaveValue(''));
  });

  it('al crear una solicitud vuelve a la primera página (m8)', async () => {
    misSolicitudes.mockImplementation(async (pagina) => ({
      data: [SOLICITUD],
      meta: { page: pagina, pageSize: 8, total: 20, totalPages: 3 },
    }));
    montar();
    await screen.findByRole('list', { name: 'Mis solicitudes de datos' });

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(misSolicitudes).toHaveBeenLastCalledWith(2));

    fireEvent.click(screen.getByRole('radio', { name: /Acceso a sus datos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    await waitFor(() => expect(crearMiSolicitud).toHaveBeenCalled());
    await waitFor(() => expect(misSolicitudes).toHaveBeenLastCalledWith(1));
  });

  it('no deja enviar sin elegir el tipo', () => {
    montar();

    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeDisabled();
    expect(screen.getByLabelText('Detalle (opcional)')).toHaveAttribute('maxlength', '500');
  });

  it('avisa con un toast cuando el servidor rechaza la solicitud', async () => {
    crearMiSolicitud.mockRejectedValueOnce(new Error('La solicitud ya existe'));
    montar();

    fireEvent.click(screen.getByRole('radio', { name: /Acceso a sus datos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('No fue posible enviar la solicitud'),
    );
  });
});
