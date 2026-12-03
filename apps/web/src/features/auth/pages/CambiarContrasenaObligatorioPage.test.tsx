import type { SesionActual } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from '@/features/auth/api';

import { CambiarContrasenaObligatorioPage } from './CambiarContrasenaObligatorioPage';

vi.mock('@/features/auth/api', () => ({
  authApi: { me: vi.fn(), cambiarContrasena: vi.fn(), aceptarPolitica: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const me = vi.mocked(authApi.me);
const cambiar = vi.mocked(authApi.cambiarContrasena);

function sesion(avisos: Partial<SesionActual> = {}): SesionActual {
  return {
    id: 'u1',
    email: 'cliente@oasis.com',
    rol: 'CLIENTE',
    nombre: 'Luis Mora',
    clienteId: '55555555-5555-4555-8555-555555555555',
    debeCambiarContrasena: true,
    politicaPendiente: true,
    politicaAceptadaEn: null,
    ...avisos,
  };
}

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/cambiar-contrasena']}>
        <Routes>
          <Route path="/cambiar-contrasena" element={<CambiarContrasenaObligatorioPage />} />
          <Route path="/" element={<p>Portal del cliente</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function llenar(actual: string, nueva: string) {
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: actual } });
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: nueva } });
  fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
    target: { value: nueva },
  });
  fireEvent.click(screen.getByTestId('boton-cambiar-contrasena'));
}

beforeEach(() => {
  me.mockResolvedValue(sesion());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CambiarContrasenaObligatorioPage (D2)', () => {
  it('explica el primer ingreso y no ofrece el menú de la cuenta', async () => {
    montar();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cambie su contraseña' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Es su primer ingreso/)).toBeInTheDocument();
    expect(screen.getByTestId('formulario-contrasena')).toBeInTheDocument();
    expect(screen.queryByTestId('menu-usuario')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('al cambiar la contraseña el aviso desaparece y la sesión sigue al portal', async () => {
    let pendiente = true;
    me.mockImplementation(async () => sesion({ debeCambiarContrasena: pendiente }));
    cambiar.mockImplementation(async () => {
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

    llenar('Temp.Clave123', 'Nueva.Clave12');

    await waitFor(() =>
      expect(cambiar).toHaveBeenCalledWith({ actual: 'Temp.Clave123', nueva: 'Nueva.Clave12' }),
    );
    expect(await screen.findByText('Portal del cliente')).toBeInTheDocument();
  });

  it('sin la contraseña pendiente no se queda en esta pantalla', async () => {
    me.mockResolvedValue(sesion({ debeCambiarContrasena: false }));
    montar();

    expect(await screen.findByText('Portal del cliente')).toBeInTheDocument();
    expect(screen.queryByTestId('formulario-contrasena')).not.toBeInTheDocument();
  });
});
