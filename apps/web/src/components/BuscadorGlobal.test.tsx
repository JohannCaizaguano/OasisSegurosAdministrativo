import type { Cliente } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '@/features/clientes/api';

import { BuscadorGlobal } from './BuscadorGlobal';

vi.mock('@/features/clientes/api', () => ({ clientesApi: { listar: vi.fn() } }));

function cliente(indice: number): Cliente {
  return {
    id: `11111111-1111-1111-1111-11111111111${indice}`,
    tipoIdentificacion: 'CEDULA',
    identificacion: `171003406${indice}`,
    nombres: `Cliente ${indice}`,
    apellidos: 'Prueba',
    email: `cliente${indice}@correo.ec`,
    telefono: '0999999999',
    activo: true,
    tienePolizas: false,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
  };
}

/** El API devuelve como máximo cuatro clientes por búsqueda (pageSize 4). */
function respondeCon(cantidad: number) {
  const data = Array.from({ length: cantidad }, (_, indice) => cliente(indice));
  vi.mocked(clientesApi.listar).mockResolvedValue({
    data,
    meta: { page: 1, pageSize: 4, total: cantidad, totalPages: 1 },
  });
}

function Ubicacion() {
  const { pathname, search } = useLocation();
  return <span data-testid="ubicacion">{`${pathname}${search}`}</span>;
}

function montar() {
  const clienteQuery = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={clienteQuery}>
      <MemoryRouter initialEntries={['/']}>
        <BuscadorGlobal />
        <Routes>
          <Route path="/" element={<p>Inicio</p>} />
          <Route path="/clientes" element={<Ubicacion />} />
          <Route path="/clientes/:id" element={<Ubicacion />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function campo() {
  return screen.getByRole('combobox', { name: 'Buscar cliente' });
}

function lista() {
  return screen.getByRole('listbox', { name: 'Resultados de clientes' });
}

beforeEach(() => respondeCon(0));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('BuscadorGlobal', () => {
  it('busca en el servidor con retardo y agrupa hasta cuatro clientes', async () => {
    respondeCon(6);
    montar();

    fireEvent.change(campo(), { target: { value: 'ana' } });
    expect(clientesApi.listar).not.toHaveBeenCalled();

    await waitFor(() => expect(clientesApi.listar).toHaveBeenCalledTimes(1));
    expect(vi.mocked(clientesApi.listar).mock.calls[0]?.[0]).toMatchObject({
      q: 'ana',
      page: 1,
      pageSize: 4,
    });

    expect(await screen.findByRole('listbox', { name: 'Resultados de clientes' })).toBeVisible();
    expect(screen.getByText('Clientes')).toBeInTheDocument();
    expect(within(lista()).getAllByRole('option')).toHaveLength(4);
    expect(within(lista()).getByRole('option', { name: /Cliente 0/ })).toHaveAttribute(
      'href',
      `/clientes/${cliente(0).id}`,
    );
  });

  it('la tecla / enfoca el buscador cuando el foco no está en un campo', () => {
    montar();

    expect(campo()).not.toHaveFocus();
    fireEvent.keyDown(document.body, { key: '/' });
    expect(campo()).toHaveFocus();
  });

  it('no secuestra la tecla / si el foco está en un campo de texto', () => {
    montar();
    const otro = document.createElement('input');
    document.body.appendChild(otro);
    otro.focus();

    fireEvent.keyDown(otro, { key: '/' });

    expect(otro).toHaveFocus();
    expect(campo()).not.toHaveFocus();
    otro.remove();
  });

  it('cierra con Esc y devuelve el foco al campo', async () => {
    respondeCon(2);
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });
    expect(await screen.findByRole('option', { name: /Cliente 0/ })).toBeInTheDocument();

    fireEvent.keyDown(campo(), { key: 'Escape' });

    expect(
      screen.queryByRole('listbox', { name: 'Resultados de clientes' }),
    ).not.toBeInTheDocument();
    expect(campo()).toHaveFocus();
  });

  it('cierra al pulsar fuera de la lista', async () => {
    respondeCon(2);
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });
    expect(await screen.findByRole('option', { name: /Cliente 0/ })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);

    await waitFor(() =>
      expect(
        screen.queryByRole('listbox', { name: 'Resultados de clientes' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('recorre los resultados con las flechas y abre el cliente con Enter', async () => {
    respondeCon(3);
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });
    await screen.findByRole('option', { name: /Cliente 0/ });

    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(campo()).toHaveAttribute('aria-activedescendant', `opcion-${cliente(0).id}`);
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(within(lista()).getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(campo(), { key: 'Enter' });

    expect(await screen.findByTestId('ubicacion')).toHaveTextContent(`/clientes/${cliente(1).id}`);
  });

  it('con el campo enfocado y vacío ofrece accesos rápidos que se recorren con el teclado', () => {
    montar();

    fireEvent.focus(campo());

    const accesos = screen.getByRole('listbox', { name: 'Accesos rápidos' });
    const opciones = within(accesos).getAllByRole('option');
    [
      'Pagos por validar',
      'Registrar pago',
      'Nueva póliza',
      'Cartera vencida',
      'Verificar recibo',
    ].forEach((nombre, indice) => expect(opciones[indice]).toHaveAccessibleName(nombre));
    expect(opciones[3]).toHaveAccessibleDescription('Cuotas que ya vencieron');
    expect(within(accesos).getByRole('option', { name: 'Cartera vencida' })).toHaveAttribute(
      'href',
      '/cartera?vista=VENCIDAS',
    );
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(within(accesos).getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('Ctrl K enfoca el buscador aunque el foco esté en un campo de texto', () => {
    montar();
    const otro = document.createElement('input');
    document.body.appendChild(otro);
    otro.focus();

    fireEvent.keyDown(otro, { key: 'k', ctrlKey: true });

    expect(campo()).toHaveFocus();
    otro.remove();
  });

  it('avisa cuando no hay coincidencias', async () => {
    respondeCon(0);
    montar();
    fireEvent.change(campo(), { target: { value: 'zzz' } });

    expect(await screen.findByText('Sin coincidencias')).toBeInTheDocument();
  });

  it('muestra un mensaje breve si la búsqueda falla', async () => {
    vi.mocked(clientesApi.listar).mockRejectedValue(new Error('sin red'));
    montar();
    fireEvent.change(campo(), { target: { value: 'ana' } });

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo buscar');
  });

  it('resalta la parte del nombre que coincide y muestra la identificación', async () => {
    respondeCon(1);
    montar();
    fireEvent.change(campo(), { target: { value: 'clie' } });

    const opcion = await screen.findByRole('option', { name: /Cliente 0/ });
    expect(within(opcion).getByText('Clie', { selector: 'mark' })).toBeInTheDocument();
    expect(opcion).toHaveTextContent(cliente(0).identificacion);
    expect(within(opcion).getByText('C0')).toHaveAttribute('aria-hidden', 'true');
  });

  it('en la cabecera explica el teclado al pie de la lista', () => {
    montar();
    fireEvent.focus(campo());

    expect(screen.getByText(/para moverse/)).toHaveTextContent(
      '↑↓ para moverse · Enter para abrir · Esc para cerrar',
    );
  });
});
