import type { SesionActual } from '@oasis/shared';
import { POLITICA_DATOS_VERSION } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from '@/features/auth/api';

import { PoliticaPage } from './PoliticaPage';

vi.mock('@/features/auth/api', () => ({
  authApi: { me: vi.fn(), aceptarPolitica: vi.fn(), cambiarContrasena: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const me = vi.mocked(authApi.me);
const aceptar = vi.mocked(authApi.aceptarPolitica);

function sesion(avisos: Partial<SesionActual> = {}): SesionActual {
  return {
    id: 'u1',
    email: 'cliente@oasis.com',
    rol: 'CLIENTE',
    nombre: 'Luis Mora',
    clienteId: '55555555-5555-4555-8555-555555555555',
    debeCambiarContrasena: false,
    politicaPendiente: false,
    politicaAceptadaEn: null,
    ...avisos,
  };
}

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/politica']}>
        <Routes>
          <Route path="/politica" element={<PoliticaPage />} />
          <Route path="/" element={<p>Portal del cliente</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  me.mockResolvedValue(sesion());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PoliticaPage (HU-33)', () => {
  it('muestra el texto de la política v1.0', async () => {
    montar();

    expect(await screen.findByRole('heading', { name: '1. Responsable' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '11. Cambios' })).toBeInTheDocument();
    expect(
      screen.getByText('No usamos sus datos para publicidad ni los vendemos.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Versión 1.0/)).toBeInTheDocument();
  });

  it('exige la casilla y envía la versión vigente; después vuelve al portal', async () => {
    let pendiente = true;
    me.mockImplementation(async () => sesion({ politicaPendiente: pendiente }));
    aceptar.mockImplementation(async () => {
      pendiente = false;
      return {
        accessToken: 'token-nuevo',
        usuario: {
          id: 'u1',
          email: 'cliente@oasis.com',
          rol: 'CLIENTE',
          nombre: 'Luis Mora',
          clienteId: '55555555-5555-4555-8555-555555555555',
        },
      };
    });
    montar();

    const casilla = await screen.findByLabelText(/he leído y acepto/i);
    const boton = screen.getByTestId('boton-aceptar-politica');
    expect(boton).toBeDisabled();
    expect(screen.getByText(/Marque la casilla para poder continuar/)).toBeInTheDocument();

    fireEvent.click(casilla);
    expect(boton).toBeEnabled();
    fireEvent.click(boton);

    await waitFor(() => expect(aceptar).toHaveBeenCalledWith({ version: POLITICA_DATOS_VERSION }));
    expect(await screen.findByText('Portal del cliente')).toBeInTheDocument();
  });

  it('sin la política pendiente recuerda la fecha de aceptación y no la vuelve a pedir', async () => {
    me.mockResolvedValue(
      sesion({ politicaPendiente: false, politicaAceptadaEn: '2026-11-20T15:00:00.000Z' }),
    );
    montar();

    expect(await screen.findByText(/aceptó esta versión el/i)).toHaveTextContent('20/11/2026');
    expect(screen.queryByLabelText(/he leído y acepto/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Volver al inicio/ })).toHaveAttribute('href', '/');
  });

  it('marca el isologo de la pantalla obligatoria como no arrastrable', async () => {
    montar();

    await screen.findByRole('heading', { name: '1. Responsable' });
    expect(screen.getByRole('img', { name: 'Oasis Seguros' })).toHaveAttribute(
      'draggable',
      'false',
    );
  });
});
