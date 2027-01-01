import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { authApi } from '../api';
import { RecuperarContrasenaPage } from './RecuperarContrasenaPage';

vi.mock('../api', () => ({
  authApi: {
    solicitarRecuperacion: vi.fn(),
  },
}));

const solicitarRecuperacion = vi.mocked(authApi.solicitarRecuperacion);

function montar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={['/recuperar']}>
        <RecuperarContrasenaPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('RecuperarContrasenaPage (HU-31)', () => {
  it('envía el correo normalizado y muestra el mensaje neutro con enlace al login', async () => {
    solicitarRecuperacion.mockResolvedValue({
      mensaje: 'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.',
    });
    montar();

    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: '  USUARIO@OASIS.EC  ' },
    });
    fireEvent.click(screen.getByTestId('boton-recuperar'));

    await waitFor(() =>
      expect(solicitarRecuperacion).toHaveBeenCalledWith({ email: 'usuario@oasis.ec' }),
    );
    expect(await screen.findByTestId('recuperar-enviado')).toHaveTextContent(
      'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.',
    );
    expect(screen.getByRole('link', { name: /Volver a iniciar sesión/i })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('valida el formato del correo antes de llamar al API', async () => {
    montar();

    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'no-es-correo' },
    });
    fireEvent.click(screen.getByTestId('boton-recuperar'));

    expect(await screen.findByText('Correo electrónico inválido')).toBeInTheDocument();
    expect(solicitarRecuperacion).not.toHaveBeenCalled();
  });

  it('muestra error del API si falla la solicitud (p. ej. límite de tasa)', async () => {
    solicitarRecuperacion.mockRejectedValue(
      new ApiError(
        { statusCode: 429, code: 'DEMASIADAS_PETICIONES', message: 'Demasiados intentos' },
        429,
      ),
    );
    montar();

    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'usuario@oasis.ec' },
    });
    fireEvent.click(screen.getByTestId('boton-recuperar'));

    const alerta = await screen.findByTestId('error-recuperar');
    expect(alerta).toHaveAttribute('role', 'alert');
    expect(alerta).toHaveTextContent('Demasiados intentos');
  });
});
