import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/lib/auth-store';

import { authApi } from '../api';
import { SegundoFactorCard } from './SegundoFactorCard';

vi.mock('../api', () => ({
  authApi: {
    iniciarTotp: vi.fn(),
    confirmarTotp: vi.fn(),
    desactivarTotp: vi.fn(),
    regenerarCodigosTotp: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const iniciarTotp = vi.mocked(authApi.iniciarTotp);
const confirmarTotp = vi.mocked(authApi.confirmarTotp);
const desactivarTotp = vi.mocked(authApi.desactivarTotp);
const regenerarCodigosTotp = vi.mocked(authApi.regenerarCodigosTotp);

const CODIGOS = [
  'AAAA-1111',
  'BBBB-2222',
  'CCCC-3333',
  'DDDD-4444',
  'EEEE-5555',
  'FFFF-6666',
  'GGGG-7777',
  'HHHH-8888',
];

function montar(totpActivo = false) {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'admin@oasis.com',
      rol: 'ADMIN',
      nombre: 'Admin Oasis',
      clienteId: null,
      totpActivo,
    },
  });
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <SegundoFactorCard />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('SegundoFactorCard (HU-52)', () => {
  it('permite iniciar, mostrar QR y clave secreta, confirmar y ver los 8 códigos una sola vez', async () => {
    iniciarTotp.mockResolvedValue({
      secreto: 'JBSWY3DPEHPK3PXP',
      otpauthUrl: 'otpauth://totp/Oasis%20Seguros:admin%40oasis.com?secret=JBSWY3DPEHPK3PXP',
    });
    confirmarTotp.mockResolvedValue({ codigosRecuperacion: CODIGOS });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    montar(false);

    expect(screen.getByTestId('estado-totp')).toHaveTextContent('Por activar');
    fireEvent.click(screen.getByTestId('boton-activar-totp'));

    expect(await screen.findByTestId('secreto-totp')).toHaveTextContent('JBSWY3DPEHPK3PXP');
    expect(
      screen.getByLabelText('Código QR para aplicación de autenticación').querySelector('svg'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('boton-copiar-secreto'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP'));

    fireEvent.change(screen.getByLabelText('Código de 6 dígitos'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByTestId('boton-confirmar-totp'));

    await waitFor(() => expect(confirmarTotp).toHaveBeenCalledWith({ codigo: '123456' }));

    const panel = await screen.findByTestId('panel-codigos-recuperacion');
    expect(panel).toHaveTextContent(/No se volverán a mostrar/i);
    expect(within(panel).getAllByRole('listitem')).toHaveLength(8);
    expect(useAuthStore.getState().usuario?.totpActivo).toBe(true);

    fireEvent.click(screen.getByTestId('boton-copiar-codigos'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(CODIGOS.join('\n')));

    fireEvent.click(screen.getByTestId('boton-cerrar-codigos'));
    expect(screen.queryByTestId('panel-codigos-recuperacion')).not.toBeInTheDocument();
  });

  it('permite regenerar códigos de recuperación cuando TOTP está activo', async () => {
    regenerarCodigosTotp.mockResolvedValue({ codigosRecuperacion: CODIGOS });
    montar(true);

    expect(screen.getByTestId('estado-totp')).toHaveTextContent('Activo');
    fireEvent.click(screen.getByTestId('boton-regenerar-codigos'));

    const dialogo = await screen.findByRole('dialog');
    fireEvent.change(within(dialogo).getByLabelText('Contraseña actual'), {
      target: { value: 'Admin.Segura123' },
    });
    fireEvent.change(within(dialogo).getByLabelText('Código TOTP'), {
      target: { value: '654321' },
    });
    fireEvent.click(within(dialogo).getByTestId('confirmar-regenerar-totp'));

    await waitFor(() =>
      expect(regenerarCodigosTotp).toHaveBeenCalledWith({
        contrasenaActual: 'Admin.Segura123',
        codigo: '654321',
      }),
    );
    expect(await screen.findByTestId('panel-codigos-recuperacion')).toBeInTheDocument();
  });

  it('permite desactivar el segundo factor pidiendo contraseña actual y código', async () => {
    desactivarTotp.mockResolvedValue({ totpActivo: false });
    montar(true);

    fireEvent.click(screen.getByTestId('boton-desactivar-totp'));

    const dialogo = await screen.findByRole('dialog');
    fireEvent.change(within(dialogo).getByLabelText('Contraseña actual'), {
      target: { value: 'Admin.Segura123' },
    });
    fireEvent.change(within(dialogo).getByLabelText('Código TOTP o de recuperación'), {
      target: { value: 'AAAA-1111' },
    });
    fireEvent.click(within(dialogo).getByTestId('confirmar-desactivar-totp'));

    await waitFor(() =>
      expect(desactivarTotp).toHaveBeenCalledWith({
        contrasenaActual: 'Admin.Segura123',
        codigo: 'AAAA-1111',
      }),
    );
    expect(useAuthStore.getState().usuario?.totpActivo).toBe(false);
    expect(screen.getByTestId('estado-totp')).toHaveTextContent('Por activar');
  });
});
