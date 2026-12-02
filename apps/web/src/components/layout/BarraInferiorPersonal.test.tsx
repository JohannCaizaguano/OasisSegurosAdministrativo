import type { Rol } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';
import { useAuthStore } from '@/lib/auth-store';

import { BarraInferiorPersonal } from './BarraInferiorPersonal';

vi.mock('@/features/pagos/api', () => ({ pagosApi: { porValidar: vi.fn() } }));

function montar(rol: Rol, ruta = '/', pendientes = 0) {
  vi.mocked(pagosApi.porValidar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 1, total: pendientes, totalPages: 1 },
  });
  useAuthStore.setState({
    accessToken: 't',
    autenticado: true,
    usuario: { id: 'u', email: 'a@oasis.com', rol, nombre: 'Ana Villacís', clienteId: null },
  });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>
        <BarraInferiorPersonal rol={rol} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const barra = () => within(screen.getByRole('navigation', { name: 'Navegación del personal' }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('BarraInferiorPersonal', () => {
  it('ofrece cuatro destinos y «Más», con el activo marcado', () => {
    montar('OPERADOR', '/polizas');

    expect(
      barra()
        .getAllByRole('link')
        .map((enlace) => enlace.textContent),
    ).toEqual(['Inicio', 'Pagos', 'Pólizas', 'Cartera']);
    expect(barra().getByRole('link', { name: 'Pólizas' })).toHaveAttribute('aria-current', 'page');
    expect(barra().getByRole('button', { name: 'Más' })).not.toHaveAttribute('aria-current');
  });

  it('muestra los pagos por validar y abre la lista filtrada', async () => {
    montar('OPERADOR', '/', 3);

    const enlace = await barra().findByRole('link', { name: 'Pagos, 3 por validar' });
    expect(enlace).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
  });

  it('«Más» abre la hoja con Clientes, Recibos y Verificar recibo, y la cuenta', () => {
    montar('OPERADOR');

    fireEvent.click(barra().getByRole('button', { name: 'Más' }));

    const hoja = within(screen.getByRole('dialog', { name: 'Más opciones' }));
    for (const texto of ['Clientes', 'Recibos', 'Verificar recibo', 'Cambiar contraseña']) {
      expect(hoja.getByRole('link', { name: texto })).toBeInTheDocument();
    }
    expect(hoja.queryByRole('link', { name: 'Admin.' })).not.toBeInTheDocument();
    expect(hoja.getByText('Operador')).toBeInTheDocument();
    expect(hoja.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
  });

  it('solo el ADMIN ve «Admin.» y la hoja se cierra al navegar', () => {
    montar('ADMIN');

    fireEvent.click(barra().getByRole('button', { name: 'Más' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Admin.' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('marca «Más» cuando el destino actual vive en la hoja', () => {
    montar('ADMIN', '/recibos/verificar');

    expect(barra().getByRole('button', { name: 'Más' })).toHaveAttribute('aria-current', 'page');
  });
});
