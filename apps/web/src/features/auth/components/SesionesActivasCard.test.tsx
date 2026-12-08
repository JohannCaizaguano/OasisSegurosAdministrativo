import type { SesionActiva } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from '../api';
import { SesionesActivasCard } from './SesionesActivasCard';

vi.mock('../api', () => ({
  authApi: {
    sesiones: vi.fn(),
    cerrarSesionActiva: vi.fn(),
    cerrarOtrasSesiones: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const SESION_ACTUAL: SesionActiva = {
  sid: 'sid-actual',
  dispositivo: 'Chrome en Linux',
  ipRed: '190.12.45.0/24',
  creadaEn: '2026-12-07T10:00:00.000Z',
  ultimaActividadEn: '2026-12-07T12:00:00.000Z',
  esActual: true,
};

const SESION_REMOTA: SesionActiva = {
  sid: 'sid-remota',
  dispositivo: 'Safari en iPhone',
  ipRed: '181.39.10.0/24',
  creadaEn: '2026-12-06T14:00:00.000Z',
  ultimaActividadEn: '2026-12-07T09:30:00.000Z',
  esActual: false,
};

function montar() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SesionesActivasCard />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(authApi.sesiones).mockResolvedValue([SESION_ACTUAL, SESION_REMOTA]);
  vi.mocked(authApi.cerrarSesionActiva).mockResolvedValue(undefined);
  vi.mocked(authApi.cerrarOtrasSesiones).mockResolvedValue(undefined);
});

afterEach(cleanup);

describe('SesionesActivasCard (HU-64)', () => {
  it('lista sesiones con dispositivo, IP truncada, última actividad y badge «Sesión actual»', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Sesiones activas' });
    const items = within(lista).getAllByRole('listitem');
    expect(items).toHaveLength(2);

    expect(within(items[0] as HTMLElement).getByText('Chrome en Linux')).toBeInTheDocument();
    expect(within(items[0] as HTMLElement).getByText('190.12.45.0/24')).toBeInTheDocument();
    expect(within(items[0] as HTMLElement).getByText('Sesión actual')).toBeInTheDocument();
    expect(
      within(items[0] as HTMLElement).queryByRole('button', { name: /Cerrar/i }),
    ).not.toBeInTheDocument();

    expect(within(items[1] as HTMLElement).getByText('Safari en iPhone')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('181.39.10.0/24')).toBeInTheDocument();
    expect(
      within(items[1] as HTMLElement).getByRole('button', { name: /Cerrar/i }),
    ).toBeInTheDocument();
  });

  it('permite cerrar una sesión remota específica y cerrar todas las demás sesiones', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Sesiones activas' });
    const remota = within(lista).getAllByRole('listitem')[1] as HTMLElement;
    fireEvent.click(within(remota).getByRole('button', { name: /Cerrar/i }));

    await waitFor(() => expect(authApi.cerrarSesionActiva).toHaveBeenCalledWith('sid-remota'));

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar todas las demás sesiones' }));

    await waitFor(() => expect(authApi.cerrarOtrasSesiones).toHaveBeenCalledTimes(1));
  });

  it('oculta «Cerrar todas las demás sesiones» cuando solo existe la sesión actual', async () => {
    vi.mocked(authApi.sesiones).mockResolvedValue([SESION_ACTUAL]);
    montar();

    await screen.findByText('Chrome en Linux');
    expect(
      screen.queryByRole('button', { name: 'Cerrar todas las demás sesiones' }),
    ).not.toBeInTheDocument();
  });
});
