import type { Rol } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';
import { useAuthStore } from '@/lib/auth-store';

import { RielPersonal } from './RielPersonal';

vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));

const USUARIO = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'ana@oasis.com',
  rol: 'ADMIN' as const,
  nombre: 'Ana Villacís',
  clienteId: null,
};

function porValidar(total: number) {
  vi.mocked(pagosApi.porValidar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 1, total, totalPages: Math.max(total, 1) },
  });
}

const ORDEN_BASE = [
  'Inicio',
  'Clientes',
  'Pólizas',
  'Pagos',
  'Cartera',
  'Recibos',
  'Verificar recibo',
];

/** jsdom no tiene medios: cada prueba dice si la pantalla es ancha (≥ 1280 px). */
function pantalla({ ancha }: { ancha: boolean }) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta: string) =>
      ({
        matches: consulta.includes('1280px') ? ancha : consulta.includes('760px'),
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

function montar(rol: Rol, ruta = '/') {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>
        <RielPersonal rol={rol} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function riel() {
  return within(screen.getByRole('navigation', { name: 'Navegación principal' }));
}

function textos() {
  return riel()
    .getAllByRole('link')
    .map((enlace) => enlace.textContent);
}

beforeEach(() => {
  porValidar(0);
  pantalla({ ancha: true });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('RielPersonal', () => {
  it('ordena el riel del OPERADOR sin «Admin.»', () => {
    montar('OPERADOR');

    expect(textos()).toEqual(ORDEN_BASE);
  });

  it('cierra el riel del ADMIN con «Admin.» al final', () => {
    montar('ADMIN');

    expect(textos()).toEqual([...ORDEN_BASE, 'Admin.']);
    expect(riel().getByRole('link', { name: 'Admin.' })).toHaveAttribute('href', '/admin');
  });

  it.each(['ADMIN', 'OPERADOR'] as const)('el %s no ve los ítems que viven en el hub', (rol) => {
    montar(rol);

    for (const texto of ['Aseguradoras', 'Usuarios', 'Bitácora']) {
      expect(riel().queryByRole('link', { name: texto }), texto).not.toBeInTheDocument();
    }
  });

  it('agrupa los ítems por sección y solo el ADMIN ve «Administración»', () => {
    montar('ADMIN');
    expect(riel().getByRole('list', { name: 'Operación' })).toBeInTheDocument();
    expect(riel().getByRole('list', { name: 'Documentos' })).toBeInTheDocument();
    expect(riel().getByRole('list', { name: 'Administración' })).toBeInTheDocument();
    cleanup();

    montar('OPERADOR');
    expect(riel().queryByRole('list', { name: 'Administración' })).not.toBeInTheDocument();
  });

  it('pone la cuenta al pie del riel con el nombre de la sesión', () => {
    useAuthStore.setState({ usuario: USUARIO, autenticado: true, accessToken: 't' });
    montar('ADMIN');

    expect(within(riel().getByTestId('menu-usuario')).getByText('Ana Villacís')).toBeVisible();
    expect(riel().getByTestId('menu-usuario')).toHaveTextContent('Administrador');
  });

  it('se expande en pantalla ancha y se contrae con «Contraer menú», que se recuerda', () => {
    montar('OPERADOR');
    const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(nav).toHaveAttribute('data-contraido', 'false');

    fireEvent.click(riel().getByRole('button', { name: 'Contraer menú' }));

    expect(nav).toHaveAttribute('data-contraido', 'true');
    expect(riel().getByRole('button', { name: 'Expandir menú' })).toBeInTheDocument();
    expect(localStorage.getItem('oasis:riel-contraido')).toBe('1');
    expect(textos()).toEqual(ORDEN_BASE.slice(0, 7));
  });

  it('entre 760 y 1279 px nace contraído', () => {
    pantalla({ ancha: false });
    montar('OPERADOR');

    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toHaveAttribute(
      'data-contraido',
      'true',
    );
  });

  it('conserva el isologo y marca en oro el ítem activo', () => {
    montar('OPERADOR', '/pagos');

    expect(riel().getByRole('img', { name: 'Oasis Seguros' })).toBeInTheDocument();
    expect(riel().getByRole('link', { name: 'Pagos' })).toHaveAttribute('aria-current', 'page');
    expect(riel().getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  });

  it('marca «Verificar recibo» en la verificación y deja libre «Recibos»', () => {
    montar('ADMIN', '/recibos/verificar/RC-1');

    expect(riel().getByRole('link', { name: 'Verificar recibo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(riel().getByRole('link', { name: 'Recibos' })).not.toHaveAttribute('aria-current');
  });

  it('marca «Admin.» en todo el hub', () => {
    montar('ADMIN', '/bitacora');

    expect(riel().getByRole('link', { name: 'Admin.' })).toHaveAttribute('aria-current', 'page');
  });

  it('conserva la píldora dorada de pagos por validar y abre la lista filtrada', async () => {
    porValidar(7);
    montar('OPERADOR');

    const enlace = await riel().findByRole('link', { name: 'Pagos, 7 por validar' });
    expect(enlace).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
    expect(within(enlace).getByTestId('pildora-por-validar')).toHaveTextContent('7');
  });
});
