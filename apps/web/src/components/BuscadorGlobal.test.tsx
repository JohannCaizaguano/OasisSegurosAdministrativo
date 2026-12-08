import type { BusquedaGlobalRespuesta } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { busquedaApi } from '@/features/busqueda/api';

import { BuscadorGlobal } from './BuscadorGlobal';

vi.mock('@/features/busqueda/api', () => ({ busquedaApi: { buscar: vi.fn() } }));

const buscar = vi.mocked(busquedaApi.buscar);

const RESULTADOS: BusquedaGlobalRespuesta = {
  clientes: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      titulo: 'Ana Pérez',
      subtitulo: '1710034065',
      ruta: '/clientes/11111111-1111-4111-8111-111111111111',
    },
  ],
  polizas: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      titulo: 'POL-0001',
      subtitulo: 'Vida · Ana Pérez',
      ruta: '/polizas/22222222-2222-4222-8222-222222222222',
    },
  ],
  recibos: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      titulo: 'RC-0123456789AB',
      subtitulo: 'Validado · 05/11/2026',
      ruta: '/recibos/33333333-3333-4333-8333-333333333333',
    },
  ],
};

function Ubicacion() {
  const { pathname } = useLocation();
  return <span data-testid="ubicacion">{pathname}</span>;
}

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/']}>
        <BuscadorGlobal />
        <Routes>
          <Route path="*" element={<Ubicacion />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function campo() {
  return screen.getByRole('combobox', { name: 'Buscar cliente, póliza o recibo' });
}

beforeEach(() => {
  vi.clearAllMocks();
  buscar.mockResolvedValue(RESULTADOS);
});

afterEach(cleanup);

describe('BuscadorGlobal', () => {
  it('con el campo vacío ofrece los accesos rápidos sin llamar al API', () => {
    montar();
    fireEvent.focus(campo());

    const lista = screen.getByRole('listbox', { name: 'Accesos rápidos' });
    expect(within(lista).getByRole('option', { name: /Pagos por validar/ })).toBeInTheDocument();
    expect(within(lista).getByRole('option', { name: /Cartera vencida/ })).toBeInTheDocument();
    expect(buscar).not.toHaveBeenCalled();
  });

  it('anuncia el alcance de la búsqueda en el campo', () => {
    montar();

    expect(campo()).toHaveAttribute('placeholder', 'Buscar cliente, póliza o recibo…');
  });

  it('la tecla «/» lleva el foco al buscador y abre los accesos rápidos', () => {
    montar();

    fireEvent.keyDown(document, { key: '/' });

    expect(campo()).toHaveFocus();
    expect(screen.getByRole('listbox', { name: 'Accesos rápidos' })).toBeInTheDocument();
  });

  it('Ctrl K y ⌘ K también llevan el foco al buscador', () => {
    montar();

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(campo()).toHaveFocus();

    fireEvent.blur(campo());
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(campo()).toHaveFocus();
  });

  it('Escape cierra la lista y devuelve el foco al campo', () => {
    montar();
    fireEvent.focus(campo());
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(campo(), { key: 'Escape' });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(campo()).toHaveFocus();
  });

  it('un clic fuera cierra la lista', () => {
    montar();
    fireEvent.focus(campo());
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('busca en clientes, pólizas y recibos y los agrupa con su título', async () => {
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });

    const lista = await screen.findByRole('listbox', { name: 'Resultados de la búsqueda' });
    await waitFor(() => expect(buscar).toHaveBeenCalledWith('ana'));
    expect(within(lista).getByText('Clientes')).toBeInTheDocument();
    expect(within(lista).getByText('Pólizas')).toBeInTheDocument();
    expect(within(lista).getByText('Recibos')).toBeInTheDocument();
    expect(within(lista).getByRole('option', { name: /Ana Pérez/ })).toHaveAttribute(
      'href',
      '/clientes/11111111-1111-4111-8111-111111111111',
    );
  });

  it('avisa cuando no hay coincidencias', async () => {
    buscar.mockResolvedValue({ clientes: [], polizas: [], recibos: [] });
    montar();
    fireEvent.change(campo(), { target: { value: 'zzz' } });

    expect(await screen.findByText('Sin coincidencias')).toBeInTheDocument();
  });

  it('avisa cuando la búsqueda falla', async () => {
    buscar.mockRejectedValue(new Error('Falló la búsqueda'));
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo buscar');
  });

  it('con el teclado recorre los grupos y abre el resultado con Enter', async () => {
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });
    await screen.findByRole('option', { name: 'RC-0123456789AB' });

    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    fireEvent.keyDown(campo(), { key: 'Enter' });

    expect(await screen.findByTestId('ubicacion')).toHaveTextContent(
      '/recibos/33333333-3333-4333-8333-333333333333',
    );
  });
});
