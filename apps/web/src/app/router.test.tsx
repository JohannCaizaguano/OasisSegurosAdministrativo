import type { Rol } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authApi } from '@/features/auth/api';
import { carteraApi } from '@/features/cartera/api';
import { pagosApi } from '@/features/pagos/api';
import { verificacionApi } from '@/features/verificacion/api';
import { useAuthStore } from '@/lib/auth-store';

import { rutas } from './router';

vi.mock('@/features/verificacion/api', () => ({ verificacionApi: { obtener: vi.fn() } }));
vi.mock('@/features/auth/api', () => ({
  authApi: {
    me: vi.fn().mockResolvedValue({}),
    logout: vi.fn().mockResolvedValue(undefined),
    cambiarContrasena: vi.fn(),
    aceptarPolitica: vi.fn(),
  },
}));
vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));
vi.mock('@/features/cartera/api', () => ({ carteraApi: { listar: vi.fn() } }));
vi.mock('@/features/usuarios/pages/UsuariosPage', () => ({
  UsuariosPage: () => <p>Cuentas del personal</p>,
}));
vi.mock('@/features/dashboard/pages/DashboardPage', () => ({
  DashboardPage: () => <p>Panel de inicio</p>,
}));
vi.mock('@/features/dashboard/hooks', () => ({
  useIndicadores: () => ({ data: undefined }),
  useSaldoOperadora: () => ({ data: undefined }),
}));
vi.mock('@/features/auditoria/pages/BitacoraPage', () => ({
  BitacoraPage: ({ incrustada }: { incrustada?: boolean }) => (
    <p>{`Registros de auditoría${incrustada ? ' (en el hub)' : ''}`}</p>
  ),
}));
vi.mock('@/features/aseguradoras/pages/AseguradorasPage', () => ({
  AseguradorasPage: () => <p>Catálogo de aseguradoras</p>,
}));
vi.mock('@/features/recibos/api', () => ({
  recibosApi: {
    listar: vi
      .fn()
      .mockResolvedValue({ data: [], meta: { page: 1, pageSize: 8, total: 0, totalPages: 1 } }),
  },
}));
vi.mock('@/features/portal/pages/PortalInicioPage', () => ({
  PortalInicioPage: () => <p>Portal del cliente</p>,
}));
vi.mock('@/features/titulares/pages/SolicitudesTitularPage', () => ({
  SolicitudesTitularPage: () => <p>Solicitudes del titular</p>,
}));

const CODIGO = 'RC-0123456789AB';

function entrar(rol: Rol) {
  useAuthStore.setState({
    accessToken: 't',
    autenticado: true,
    usuario: { id: 'u1', email: 'x@oasis.com', nombre: 'X', rol },
  });
}

/** Los dos avisos de la sesión (D2 y D4): la guarda decide con ellos a dónde ir. */
function sesion(avisos: { debeCambiarContrasena?: boolean; politicaPendiente?: boolean } = {}) {
  vi.mocked(authApi.me).mockResolvedValue({
    id: 'u1',
    email: 'x@oasis.com',
    rol: 'CLIENTE',
    nombre: 'X',
    clienteId: null,
    debeCambiarContrasena: false,
    politicaPendiente: false,
    politicaAceptadaEn: null,
    ...avisos,
  });
}

function montar(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  sesion();
  vi.mocked(verificacionApi.obtener).mockResolvedValue({
    codigo: CODIGO,
    estado: 'AUTENTICO',
    hashRecibo: `0x${'a'.repeat(64)}`,
    chainId: 80002,
    verificadoEn: '2026-10-20T16:00:00.000Z',
  });
  const paginado = { data: [], meta: { page: 1, pageSize: 1, total: 0, totalPages: 1 } };
  vi.mocked(pagosApi.porValidar).mockResolvedValue(paginado);
  vi.mocked(carteraApi.listar).mockResolvedValue(paginado);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('rutas de verificación (HU-28)', () => {
  it('sin sesión, la URL del QR lleva al login y, tras entrar, vuelve a ese código', async () => {
    const router = montar(`/recibos/verificar/${CODIGO}`);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(verificacionApi.obtener).not.toHaveBeenCalled();

    act(() => entrar('CLIENTE'));

    expect(await screen.findByTestId('resultado-verificacion')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/recibos/verificar/${CODIGO}`);
    expect(verificacionApi.obtener).toHaveBeenCalledWith(CODIGO);
  });

  it.each<Rol>(['ADMIN', 'OPERADOR', 'CLIENTE'])('el %s abre la verificación', async (rol) => {
    entrar(rol);
    const router = montar(`/recibos/verificar/${CODIGO}`);
    expect(await screen.findByTestId('resultado-verificacion')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/recibos/verificar/${CODIGO}`);
  });
});

describe('ruta del hub Admin. (D2)', () => {
  it('el ADMIN abre el hub y ve sus pestañas', async () => {
    entrar('ADMIN');
    const router = montar('/admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Admin.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('aria-current', 'page');
    expect(router.state.location.pathname).toBe('/admin');
  });

  it('el OPERADOR no entra al hub: vuelve al inicio', async () => {
    entrar('OPERADOR');
    const router = montar('/admin');

    expect(await screen.findByText('Panel de inicio')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});

describe('direcciones viejas (D4)', () => {
  it.each([
    ['/usuarios', 'usuarios'],
    ['/bitacora', 'bitacora'],
    ['/aseguradoras', 'aseguradoras'],
  ])('%s redirige a /admin con su pestaña', async (ruta, pestana) => {
    entrar('ADMIN');
    const router = montar(ruta);

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(router.state.location.search).toBe(`?pestana=${pestana}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Admin.' })).toBeInTheDocument();
  });

  it('el CLIENTE no entra al hub ni por una dirección vieja', async () => {
    entrar('CLIENTE');
    const router = montar('/usuarios');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(screen.queryByRole('heading', { level: 1, name: 'Admin.' })).not.toBeInTheDocument();
  });

  it('«/recibos/verificar» sin código vuelve a Recibos', async () => {
    entrar('OPERADOR');
    const router = montar('/recibos/verificar');

    await waitFor(() => expect(router.state.location.pathname).toBe('/recibos'));
  });

  it('«/cuenta/contrasena» lleva al ancla de la contraseña en Mi cuenta', async () => {
    entrar('OPERADOR');
    const router = montar('/cuenta/contrasena');

    await waitFor(() => expect(router.state.location.pathname).toBe('/cuenta'));
    expect(router.state.location.hash).toBe('#contrasena');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi cuenta' })).toBeInTheDocument();
  });
});

describe('ruta desconocida', () => {
  it('muestra la página 404 con identidad y la salida al inicio', async () => {
    montar('/no-existe');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' }),
    ).toBeInTheDocument();
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Oasis Seguros' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/');
  });
});

describe('ruta de importación (HU-34)', () => {
  it('el OPERADOR abre el asistente', async () => {
    entrar('OPERADOR');
    const router = montar('/importar');

    expect(await screen.findByRole('heading', { level: 1, name: 'Importar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/importar');
  });

  it('el CLIENTE no entra: vuelve al inicio', async () => {
    entrar('CLIENTE');
    const router = montar('/importar');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(screen.queryByRole('heading', { level: 1, name: 'Importar' })).not.toBeInTheDocument();
  });
});

describe('portal del cliente y solicitudes (T19 y T20)', () => {
  it('el CLIENTE abre el inicio del portal', async () => {
    entrar('CLIENTE');
    const router = montar('/portal');

    expect(await screen.findByText('Portal del cliente')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/portal');
  });

  it('el CLIENTE no entra a la cuenta del personal', async () => {
    entrar('CLIENTE');
    const router = montar('/cuenta');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(screen.queryByRole('heading', { name: 'Mi cuenta' })).not.toBeInTheDocument();
  });

  it('el OPERADOR abre las solicitudes del titular', async () => {
    entrar('OPERADOR');
    const router = montar('/solicitudes-titular');

    expect(await screen.findByText('Solicitudes del titular')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/solicitudes-titular');
  });

  it('el CLIENTE no entra a las solicitudes del titular', async () => {
    entrar('CLIENTE');
    const router = montar('/solicitudes-titular');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(screen.queryByText('Solicitudes del titular')).not.toBeInTheDocument();
  });
});

describe('primer ingreso: contraseña y política (D2 y D4)', () => {
  it('con la contraseña pendiente, cualquier ruta lleva a cambiarla', async () => {
    entrar('ADMIN');
    sesion({ debeCambiarContrasena: true });
    const router = montar('/recibos');

    await waitFor(() => expect(router.state.location.pathname).toBe('/cambiar-contrasena'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cambie su contraseña' }),
    ).toBeInTheDocument();
  });

  it('con la política pendiente, el portal lleva a la política', async () => {
    entrar('CLIENTE');
    sesion({ politicaPendiente: true });
    const router = montar('/');

    await waitFor(() => expect(router.state.location.pathname).toBe('/politica'));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Política de tratamiento de datos personales',
      }),
    ).toBeInTheDocument();
  });

  it('primero la contraseña: con las dos pendientes, la política devuelve a cambiarla', async () => {
    entrar('CLIENTE');
    sesion({ debeCambiarContrasena: true, politicaPendiente: true });
    const router = montar('/politica');

    await waitFor(() => expect(router.state.location.pathname).toBe('/cambiar-contrasena'));
  });

  it('sin avisos, la ruta abre su página', async () => {
    entrar('OPERADOR');
    const router = montar('/recibos');

    await waitFor(() => expect(router.state.location.pathname).toBe('/recibos'));
    expect(screen.queryByRole('heading', { name: 'Cambie su contraseña' })).not.toBeInTheDocument();
  });
});
