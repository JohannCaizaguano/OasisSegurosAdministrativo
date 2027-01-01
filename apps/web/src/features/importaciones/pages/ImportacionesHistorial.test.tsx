import type { ImportacionResumen, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importacionesApi } from '../api';
import { ImportarPage } from './ImportarPage';

vi.mock('../api', () => ({
  importacionesApi: {
    vistaPrevia: vi.fn(),
    confirmar: vi.fn(),
    plantilla: vi.fn(),
    listar: vi.fn(),
    erroresCsv: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const listar = vi.mocked(importacionesApi.listar);
const erroresCsv = vi.mocked(importacionesApi.erroresCsv);

const CON_ERRORES: ImportacionResumen = {
  id: '11111111-1111-4111-8111-111111111111',
  tipo: 'CLIENTES',
  nombreArchivo: 'clientes-octubre.xlsx',
  totalFilas: 40,
  exitosas: 37,
  fallidas: 3,
  creadoEn: '2026-10-01T15:30:00.000Z',
  usuarioNombre: 'Ana Villacís',
};

const SIN_ERRORES: ImportacionResumen = {
  ...CON_ERRORES,
  id: '22222222-2222-4222-8222-222222222222',
  tipo: 'POLIZAS',
  nombreArchivo: 'polizas.csv',
  totalFilas: 12,
  exitosas: 12,
  fallidas: 0,
};

function paginado(
  items: ImportacionResumen[],
  meta: Partial<RespuestaPaginada<ImportacionResumen>['meta']> = {},
): RespuestaPaginada<ImportacionResumen> {
  return {
    data: items,
    meta: { page: 1, pageSize: 8, total: items.length, totalPages: 1, ...meta },
  };
}

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <ImportarPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listar.mockResolvedValue(paginado([CON_ERRORES, SIN_ERRORES]));
  erroresCsv.mockResolvedValue({
    contenido: new Blob(['fila;columna;mensaje']),
    nombre: 'errores-clientes.csv',
  });
});

afterEach(cleanup);

describe('ImportarPage · historial (HU-80)', () => {
  it('lista las importaciones con su archivo, tipo, fecha y conteos', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Historial de importaciones' });
    await waitFor(() => expect(listar).toHaveBeenCalledWith(1));
    expect(within(lista).getByText('clientes-octubre.xlsx')).toBeInTheDocument();
    expect(within(lista).getByText('37 de 40 filas importadas')).toBeInTheDocument();
    expect(within(lista).getByText('3 errores')).toBeInTheDocument();
    expect(within(lista).getByText('polizas.csv')).toBeInTheDocument();
  });

  it('muestra la etiqueta «Pagos de aseguradora» para cargas HU-50', async () => {
    listar.mockResolvedValueOnce(
      paginado([
        {
          ...SIN_ERRORES,
          id: '33333333-3333-4333-8333-333333333333',
          tipo: 'PAGOS_ASEGURADORA',
          nombreArchivo: 'notificacion-unidos.xlsx',
        },
      ]),
    );
    montar();

    const lista = await screen.findByRole('list', { name: 'Historial de importaciones' });
    expect(within(lista).getByText('notificacion-unidos.xlsx')).toBeInTheDocument();
    expect(within(lista).getByText(/Pagos de aseguradora/)).toBeInTheDocument();
  });

  it('solo ofrece descargar los errores de las importaciones con errores', async () => {
    montar();

    const lista = await screen.findByRole('list', { name: 'Historial de importaciones' });
    expect(within(lista).getAllByRole('button', { name: /Descargar errores/ })).toHaveLength(1);

    fireEvent.click(within(lista).getByRole('button', { name: /Descargar errores/ }));
    await waitFor(() => expect(erroresCsv).toHaveBeenCalledWith(CON_ERRORES.id));
  });

  it('avisa cuando todavía no se ha importado nada', async () => {
    listar.mockResolvedValue(paginado([]));
    montar();

    expect(await screen.findByText('Sin importaciones todavía')).toBeInTheDocument();
  });

  it('pagina el historial de 8 en 8', async () => {
    listar.mockResolvedValue(paginado([CON_ERRORES], { total: 12, totalPages: 2, pageSize: 8 }));
    montar();

    await screen.findByText('clientes-octubre.xlsx');
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(2));
  });
});
