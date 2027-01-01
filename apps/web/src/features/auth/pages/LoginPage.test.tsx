import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';

import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { authApi } from '../api';
import { LoginPage } from './LoginPage';

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();
  return {
    ...actual,
    authApi: {
      login: vi.fn(),
      verificarTotpLogin: vi.fn(),
      logout: vi.fn(),
      me: vi.fn(),
      refrescar: vi.fn(),
      cambiarContrasena: vi.fn(),
    },
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const login = vi.mocked(authApi.login);
const verificarTotpLogin = vi.mocked(authApi.verificarTotpLogin);
const errorToast = vi.mocked(toast.error);

function montar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function enviarCredenciales() {
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'operador@oasis.com' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'Operador.Oasis1' },
  });
  fireEvent.click(screen.getByTestId('boton-login'));
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    accessToken: null,
    usuario: null,
    autenticado: false,
    motivoCierre: null,
  });
});

afterEach(() => {
  cleanup();
});

describe('LoginPage', () => {
  it('muestra el mensaje genérico del API ante credenciales inválidas', async () => {
    login.mockRejectedValue(
      new ApiError(
        { statusCode: 401, code: 'NO_AUTORIZADO', message: 'Credenciales inválidas' },
        401,
      ),
    );
    montar();

    enviarCredenciales();

    const aviso = await screen.findByTestId('error-login');
    expect(aviso).toHaveAttribute('role', 'alert');
    expect(aviso).toHaveTextContent('Credenciales inválidas');
    expect(errorToast).not.toHaveBeenCalled();
    expect(useAuthStore.getState().autenticado).toBe(false);
  });

  it('confirma el ingreso en el botón y después abre la sesión', async () => {
    login.mockResolvedValue({
      accessToken: 'token',
      usuario: {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'operador@oasis.com',
        rol: 'OPERADOR',
        nombre: 'Operador Oasis',
        clienteId: null,
      },
    } as Awaited<ReturnType<typeof authApi.login>>);
    montar();

    enviarCredenciales();

    expect(await screen.findByTestId('boton-login')).toHaveTextContent('Listo');
    await waitFor(() => expect(useAuthStore.getState().autenticado).toBe(true));
  });

  it('muestra los campos con su icono y la franja de confianza', () => {
    montar();

    expect(screen.getByLabelText('Correo electrónico')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
    expect(screen.getByText('Recibos verificables')).toBeInTheDocument();
    expect(screen.getByText('Datos protegidos')).toBeInTheDocument();
    expect(screen.getByText('Soporte de Oasis Seguros')).toBeInTheDocument();
  });

  it('muestra el aviso de cierre por inactividad', () => {
    useAuthStore.setState({ motivoCierre: 'inactividad' });
    montar();

    expect(screen.getByTestId('aviso-cierre')).toHaveTextContent(
      'Su sesión se cerró por inactividad.',
    );
  });

  it('muestra el aviso de cierre desde el servidor', () => {
    useAuthStore.setState({ motivoCierre: 'expirada' });
    montar();

    expect(screen.getByTestId('aviso-cierre')).toHaveTextContent(
      'Su sesión se cerró. Inicie sesión de nuevo.',
    );
  });

  it('cierra con el pie legal de Oasis Seguros en Quito y el año', () => {
    montar();

    const pie = screen.getByRole('contentinfo');
    expect(pie).toHaveTextContent('© 2026 Oasis Seguros · Quito, Ecuador');
    expect(pie).toHaveTextContent('Sus datos se usan solo para la gestión de pólizas');
  });

  it('marca las imágenes de bienvenida e isologo como no arrastrables', () => {
    const { container } = montar();

    const imagenes = container.querySelectorAll('img');
    expect(imagenes.length).toBeGreaterThanOrEqual(2);
    for (const imagen of imagenes) {
      expect(imagen).toHaveAttribute('draggable', 'false');
    }
  });

  it('ofrece el enlace «¿Olvidó su contraseña?» hacia /recuperar (HU-31)', () => {
    montar();

    const enlace = screen.getByRole('link', { name: '¿Olvidó su contraseña?' });
    expect(enlace).toHaveAttribute('href', '/recuperar');
  });

  it('muestra el paso de verificación TOTP cuando el API devuelve requiereTotp y completa la sesión (HU-52)', async () => {
    login.mockResolvedValue({
      requiereTotp: true,
      desafioTotp: 'desafio-abc-123',
    });
    verificarTotpLogin.mockResolvedValue({
      accessToken: 'token-admin',
      usuario: {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'admin@oasis.com',
        rol: 'ADMIN',
        nombre: 'Admin Oasis',
        clienteId: null,
        totpActivo: true,
      },
    });
    montar();

    enviarCredenciales();

    expect(await screen.findByTestId('formulario-totp-login')).toBeInTheDocument();
    expect(useAuthStore.getState().autenticado).toBe(false);

    fireEvent.change(screen.getByLabelText('Código de verificación'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByTestId('boton-verificar-totp'));

    await waitFor(() =>
      expect(verificarTotpLogin).toHaveBeenCalledWith({
        desafioTotp: 'desafio-abc-123',
        codigo: '123456',
      }),
    );
    expect(await screen.findByTestId('boton-verificar-totp')).toHaveTextContent('Listo');
    await waitFor(() => expect(useAuthStore.getState().autenticado).toBe(true));
  });
});
