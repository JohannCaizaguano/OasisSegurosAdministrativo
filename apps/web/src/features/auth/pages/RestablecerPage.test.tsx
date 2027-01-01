import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { authApi } from '../api';
import { RestablecerPage } from './RestablecerPage';

vi.mock('../api', () => ({
  authApi: {
    restablecerContrasena: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const restablecerContrasena = vi.mocked(authApi.restablecerContrasena);
const toastSuccess = vi.mocked(toast.success);

function montar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={['/restablecer']}>
        <Routes>
          <Route path="/restablecer" element={<RestablecerPage />} />
          <Route path="/login" element={<div data-testid="destino-login">Login</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/restablecer');
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('RestablecerPage (HU-31)', () => {
  it('muestra aviso y enlace a /recuperar si no hay token en el hash', () => {
    montar();

    expect(screen.getByTestId('restablecer-sin-token')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Solicitar nuevo enlace/i })).toHaveAttribute(
      'href',
      '/recuperar',
    );
  });

  it('lee el token del hash, lo borra de la URL inmediatamente y restablece la contraseña', async () => {
    window.history.replaceState(null, '', '/restablecer#token=tok-seguro-123');
    const spyReplace = vi.spyOn(window.history, 'replaceState');
    restablecerContrasena.mockResolvedValue({ mensaje: 'Contraseña restablecida' });

    montar();

    expect(spyReplace).toHaveBeenCalledWith(null, '', '/restablecer');
    expect(window.location.hash).toBe('');
    expect(restablecerContrasena).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'Clave.Segura2027!' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
      target: { value: 'Clave.Segura2027!' },
    });
    fireEvent.click(screen.getByTestId('boton-restablecer'));

    await waitFor(() =>
      expect(restablecerContrasena).toHaveBeenCalledWith({
        token: 'tok-seguro-123',
        nuevaContrasena: 'Clave.Segura2027!',
      }),
    );
    expect(toastSuccess).toHaveBeenCalled();
    expect(await screen.findByTestId('destino-login')).toBeInTheDocument();
    spyReplace.mockRestore();
  });

  it('valida mínimo 12 caracteres y coincidencia de confirmación', async () => {
    window.history.replaceState(null, '', '/restablecer#token=tok-123');
    montar();

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'Corta123' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
      target: { value: 'OtraClaveDistinta1' },
    });
    fireEvent.click(screen.getByTestId('boton-restablecer'));

    expect(
      await screen.findByText('La contraseña debe tener al menos 12 caracteres'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('La confirmación no coincide con la nueva contraseña'),
    ).toBeInTheDocument();
    expect(restablecerContrasena).not.toHaveBeenCalled();
  });

  it('asigna error CONTRASENA_DEBIL del API directamente al campo nuevaContrasena', async () => {
    window.history.replaceState(null, '', '/restablecer#token=tok-123');
    restablecerContrasena.mockRejectedValue(
      new ApiError(
        {
          statusCode: 422,
          code: 'REGLA_NEGOCIO',
          message: 'La contraseña es muy débil',
          details: { motivo: 'CONTRASENA_DEBIL', campo: 'nuevaContrasena' },
        },
        422,
      ),
    );
    montar();

    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: '123456789012' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
      target: { value: '123456789012' },
    });
    fireEvent.click(screen.getByTestId('boton-restablecer'));

    expect(await screen.findByText('La contraseña es muy débil')).toBeInTheDocument();
    expect(screen.getByLabelText('Nueva contraseña')).toHaveAttribute('aria-invalid', 'true');
  });
});
