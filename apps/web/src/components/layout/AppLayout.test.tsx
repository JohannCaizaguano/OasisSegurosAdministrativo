import type { UsuarioSesion } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { carteraApi } from '@/features/cartera/api';
import { dashboardApi } from '@/features/dashboard/api';
import { pagosApi } from '@/features/pagos/api';
import { useAuthStore } from '@/lib/auth-store';

import { AppLayout } from './AppLayout';

vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));
vi.mock('@/features/cartera/api', () => ({ carteraApi: { listar: vi.fn() } }));
vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { indicadores: vi.fn() } }));

/** Escritorio ancho (≥ 1280 px): riel expandido y la cuenta al pie del riel. */
function escritorio(si = true) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta: string) =>
      ({
        matches: si && /760px|1280px/.test(consulta),
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

function paginado(total: number) {
  return { data: [], meta: { page: 1, pageSize: 1, total, totalPages: Math.max(total, 1) } };
}

function porValidar(total: number) {
  vi.mocked(pagosApi.porValidar).mockResolvedValue(paginado(total));
}

function usuario(rol: UsuarioSesion['rol']): UsuarioSesion {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    email: `${rol.toLowerCase()}@oasis.com`,
    rol,
    nombre: `Usuario ${rol}`,
    clienteId: rol === 'CLIENTE' ? '22222222-2222-2222-2222-222222222222' : null,
  };
}

const RUTAS = [
  '/',
  '/pagos',
  '/recibos',
  '/recibos/verificar',
  '/clientes',
  '/admin',
  '/cuenta',
  '/portal',
  '/portal/polizas',
  '/portal/recibos',
  '/portal/cuenta',
];

function montar(rol: UsuarioSesion['rol'], entrada = '/') {
  useAuthStore.setState({ accessToken: 'token', usuario: usuario(rol), autenticado: true });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[entrada]}>
        <Routes>
          <Route element={<AppLayout />}>
            {RUTAS.map((ruta) => (
              <Route key={ruta} path={ruta} element={<p>Página {ruta}</p>} />
            ))}
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function riel() {
  return within(screen.getByRole('navigation', { name: 'Navegación principal' }));
}

function barraCliente() {
  return within(screen.getByRole('navigation', { name: 'Secciones del portal' }));
}

function cabecera() {
  return document.querySelector<HTMLElement>('[data-cabecera="personal"]');
}

beforeEach(() => {
  porValidar(0);
  vi.mocked(carteraApi.listar).mockResolvedValue(paginado(0));
  vi.mocked(dashboardApi.indicadores).mockReturnValue(new Promise(() => undefined));
  escritorio();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('AppLayout — cabecera del personal', () => {
  it('el ADMIN ve el buscador global y los avisos encima de la vista', () => {
    montar('ADMIN');

    expect(cabecera()).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Buscar cliente, póliza o recibo' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Avisos' })).toBeInTheDocument();
    expect(cabecera()).not.toContainElement(screen.getByTestId('menu-usuario'));
    expect(riel().getByTestId('menu-usuario')).toBeInTheDocument();
  });

  it('en el teléfono no monta el riel y la cuenta vuelve a la cabecera', () => {
    escritorio(false);
    montar('OPERADOR');

    expect(
      screen.queryByRole('navigation', { name: 'Navegación principal' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByTestId('menu-usuario')).toHaveLength(1);
    expect(cabecera()).toContainElement(screen.getByTestId('menu-usuario'));
  });

  it('el buscador y los avisos viven en la cabecera, no en el riel', () => {
    montar('OPERADOR');

    expect(within(cabecera() as HTMLElement).getByRole('combobox')).toBeInTheDocument();
    expect(riel().queryByRole('combobox')).not.toBeInTheDocument();
    expect(riel().queryByTestId('menu-avisos')).not.toBeInTheDocument();
  });

  it('el CLIENTE no ve la cabecera del personal', () => {
    montar('CLIENTE');

    expect(cabecera()).not.toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Buscar cliente, póliza o recibo' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('menu-avisos')).not.toBeInTheDocument();
  });
});

describe('AppLayout — menú por rol', () => {
  it('el ADMIN ve «Admin.» y ya no los ítems del hub', () => {
    montar('ADMIN');

    expect(riel().getByRole('link', { name: 'Admin.' })).toBeInTheDocument();
    for (const texto of ['Bitácora', 'Usuarios', 'Aseguradoras']) {
      expect(
        riel().queryByRole('link', { name: new RegExp(texto) }),
        texto,
      ).not.toBeInTheDocument();
    }
  });

  it('el OPERADOR no ve ningún ítem exclusivo del ADMIN', () => {
    montar('OPERADOR');

    expect(
      riel()
        .getAllByRole('link')
        .map((enlace) => enlace.textContent),
    ).toEqual([
      'Inicio',
      'Clientes',
      'Pólizas',
      'Pagos',
      'Cartera',
      'Solicitudes',
      'Recibos',
      'Reportes',
    ]);
  });

  it('el nombre del usuario sale de la sesión', () => {
    montar('ADMIN');

    expect(screen.getByTestId('menu-usuario')).toHaveTextContent('Usuario ADMIN');
  });

  it('el menú del usuario ofrece «Mi cuenta» y el cambio de contraseña en su ancla', async () => {
    montar('ADMIN');

    fireEvent.pointerDown(screen.getByTestId('menu-usuario'), { button: 0 });
    fireEvent.click(screen.getByTestId('menu-usuario'));

    expect(await screen.findByTestId('enlace-mi-cuenta')).toHaveAttribute('href', '/cuenta');
    expect(screen.getByTestId('enlace-cambiar-contrasena')).toHaveAttribute(
      'href',
      '/cuenta#contrasena',
    );
  });
});

describe('AppLayout — recorrido del teclado', () => {
  it('va del salto al contenido al riel y su cuenta, y de ahí al buscador y a los avisos', () => {
    const { container } = montar('OPERADOR');

    const tabulables = Array.from(
      container.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex]'),
    ).filter((elemento) => elemento.tabIndex >= 0 && !elemento.hasAttribute('disabled'));

    expect(tabulables[0]).toHaveTextContent('Saltar al contenido');
    expect(tabulables.slice(1, 9).map((elemento) => elemento.textContent)).toEqual([
      'Inicio',
      'Clientes',
      'Pólizas',
      'Pagos',
      'Cartera',
      'Solicitudes',
      'Recibos',
      'Reportes',
    ]);
    expect(tabulables[9]).toBe(screen.getByTestId('menu-usuario'));
    expect(tabulables[10]).toBe(screen.getByRole('button', { name: 'Contraer menú' }));
    expect(tabulables[11]).toBe(
      screen.getByRole('combobox', { name: 'Buscar cliente, póliza o recibo' }),
    );
    expect(tabulables[12]).toBe(screen.getByTestId('menu-avisos'));
  });

  it('un ítem enfocado con el teclado lleva a su página', () => {
    montar('OPERADOR');

    const pagos = riel().getByRole('link', { name: 'Pagos' });
    pagos.focus();
    expect(pagos).toHaveFocus();
    fireEvent.click(pagos);

    expect(screen.getByText('Página /pagos')).toBeInTheDocument();
    expect(riel().getByRole('link', { name: 'Pagos' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('AppLayout — portal del cliente', () => {
  it('el CLIENTE ve la barra inferior y no el riel', () => {
    montar('CLIENTE');

    expect(
      screen.queryByRole('navigation', { name: 'Navegación principal' }),
    ).not.toBeInTheDocument();
    expect(
      barraCliente()
        .getAllByRole('link')
        .map((enlace) => enlace.textContent),
    ).toEqual(['Inicio', 'Pólizas', 'Pagos', 'Recibos', 'Cuenta']);
  });

  it('cada pestaña lleva a su página del portal', () => {
    montar('CLIENTE');

    expect(barraCliente().getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/portal');
    expect(barraCliente().getByRole('link', { name: 'Pólizas' })).toHaveAttribute(
      'href',
      '/portal/polizas',
    );
    expect(barraCliente().getByRole('link', { name: 'Pagos' })).toHaveAttribute(
      'href',
      '/portal/pagos',
    );
    expect(barraCliente().getByRole('link', { name: 'Recibos' })).toHaveAttribute(
      'href',
      '/portal/recibos',
    );
    expect(barraCliente().getByRole('link', { name: 'Cuenta' })).toHaveAttribute(
      'href',
      '/portal/cuenta',
    );
  });

  it('marca la pestaña de la sección abierta, también en un detalle', () => {
    montar('CLIENTE', '/portal/polizas');

    expect(barraCliente().getByRole('link', { name: 'Pólizas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(barraCliente().getByRole('link', { name: 'Inicio' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('el CLIENTE conserva el menú del usuario en su cabecera de noche', () => {
    montar('CLIENTE');

    expect(screen.getByTestId('menu-usuario')).toHaveTextContent('Usuario CLIENTE');
  });

  it('el menú del CLIENTE lleva a la cuenta del portal, no a la del personal', async () => {
    montar('CLIENTE');

    fireEvent.pointerDown(screen.getByTestId('menu-usuario'), { button: 0 });
    fireEvent.click(screen.getByTestId('menu-usuario'));

    expect(await screen.findByTestId('enlace-mi-cuenta')).toHaveAttribute('href', '/portal/cuenta');
    expect(screen.getByTestId('enlace-cambiar-contrasena')).toHaveAttribute(
      'href',
      '/portal/cuenta#contrasena',
    );
  });
});

describe('AppLayout — píldora de pagos por validar (D26 c)', () => {
  it('con 0 pagos por validar no muestra la cifra', async () => {
    montar('OPERADOR');
    await waitFor(() => expect(pagosApi.porValidar).toHaveBeenCalled());
    expect(riel().getByRole('link', { name: 'Pagos' })).toHaveAttribute('href', '/pagos');
    expect(riel().queryByTestId('pildora-por-validar')).not.toBeInTheDocument();
  });

  it('con N pagos por validar los cuenta en el enlace y abre la lista filtrada', async () => {
    porValidar(7);
    montar('ADMIN');
    const enlace = await riel().findByRole('link', { name: 'Pagos, 7 por validar' });
    expect(enlace).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
    expect(within(enlace).getByTestId('pildora-por-validar')).toHaveTextContent('7');
  });

  it('el CLIENTE no la pide', () => {
    montar('CLIENTE');
    expect(pagosApi.porValidar).not.toHaveBeenCalled();
  });
});

describe('AppLayout — Cartera (HU-38)', () => {
  it.each(['ADMIN', 'OPERADOR'] as const)('el %s ve «Cartera» en el riel', (rol) => {
    montar(rol);
    expect(riel().getByRole('link', { name: 'Cartera' })).toHaveAttribute('href', '/cartera');
  });

  it('el CLIENTE no ve «Cartera»', () => {
    montar('CLIENTE');
    expect(screen.queryByRole('link', { name: 'Cartera' })).not.toBeInTheDocument();
  });
});
