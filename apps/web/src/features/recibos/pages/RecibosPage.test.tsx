import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { EstadoRecibo, ReciboResumen } from '@oasis/shared';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Link, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recibosApi } from '../api';
import { RecibosPage } from './RecibosPage';

vi.mock('../api', () => ({ recibosApi: { listar: vi.fn() } }));

const listar = vi.mocked(recibosApi.listar);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

beforeEach(() => {
  vi.clearAllMocks();
});

function Ubicacion() {
  const { pathname } = useLocation();
  return <output data-testid="ubicacion">{pathname}</output>;
}

function montar(ruta = '/recibos') {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[ruta]}>
        <RecibosPage />
        <Ubicacion />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function recibo(estado: EstadoRecibo, indice = 0): ReciboResumen {
  return {
    id: `9b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4${indice}`,
    codigo: `RC-0123456789A${indice}`,
    estado,
    idOnchain: `0x${'1'.repeat(64)}`,
    hashRecibo: `0x${'a'.repeat(64)}`,
    creadoEn: '2026-10-20T15:00:00.000Z',
  };
}

function conRecibos(...estados: EstadoRecibo[]) {
  listar.mockResolvedValue({
    data: estados.map((estado, i) => recibo(estado, i)),
    meta: { page: 1, pageSize: 8, total: estados.length, totalPages: 1 },
  });
}

/** Solo las consultas de la lista (8 por página, sin estado); las cifras piden 1. */
function llamadasDeLista() {
  return listar.mock.calls
    .map(([filtros]) => filtros)
    .filter((filtros) => filtros.pageSize === 8 && filtros.estado === undefined);
}

describe('RecibosPage · filtro desde la URL', () => {
  it('abre filtrada por el estado de la URL y lo suelta al volver a Recibos', async () => {
    conRecibos('FALLIDO');
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/recibos?estado=FALLIDO']}>
          <RecibosPage />
          <Link to="/recibos">Recibos</Link>
          <Ubicacion />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(expect.objectContaining({ estado: 'FALLIDO' })),
    );

    fireEvent.click(screen.getByRole('link', { name: 'Recibos' }));

    await waitFor(() => expect(llamadasDeLista().length).toBeGreaterThan(0));
  });
});

describe('RecibosPage', () => {
  it('sin recibos explica y propone ir a Pagos', async () => {
    listar.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 8, total: 0, totalPages: 0 },
    });
    montar();

    expect(await screen.findByText('Sin recibos todavía')).toBeInTheDocument();
    expect(screen.getByText('Cada pago validado emite un recibo.')).toBeInTheDocument();
    expect(screen.queryByText(/polygon/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Pagos' })).toHaveAttribute('href', '/pagos');
    expect(screen.getByTestId('leyenda-estados')).toBeInTheDocument();
  });

  it('ofrece el acceso al verificador arriba de la lista (D2)', async () => {
    conRecibos('ANCLADO');
    montar();

    const verificador = await screen.findByRole('search', { name: 'Verificar un recibo' });
    fireEvent.change(within(verificador).getByLabelText('Código del recibo'), {
      target: { value: ' rc-0123456789a0 ' },
    });
    fireEvent.click(within(verificador).getByRole('button', { name: 'Verificar' }));

    expect(screen.getByTestId('ubicacion')).toHaveTextContent('/recibos/verificar/RC-0123456789A0');
  });

  it('la franja cuenta por estado, «Fallidos» es la cifra que pide atención y filtra la lista', async () => {
    const totales: Record<string, number> = {
      ANCLADO: 5,
      PENDIENTE_ANCLAJE: 2,
      FALLIDO: 1,
      ANULADO: 0,
    };
    listar.mockImplementation(async (filtros) => {
      if (filtros.pageSize === 1) {
        const total = filtros.estados
          ? filtros.estados.reduce((suma, estado) => suma + (totales[estado] ?? 0), 0)
          : (totales[filtros.estado ?? ''] ?? 0);
        return {
          data: [],
          meta: { page: 1, pageSize: 1, total, totalPages: 0 },
        };
      }
      return {
        data: [recibo('ANCLADO')],
        meta: { page: filtros.page, pageSize: 8, total: 9, totalPages: 2 },
      };
    });
    montar();

    const fallidos = await screen.findByRole('button', { name: /Fallidos/ });
    expect(fallidos).toHaveAttribute('data-atencion', 'true');
    await waitFor(() => expect(fallidos).toHaveTextContent('1'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Anclados/ })).toHaveTextContent('5'),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /En proceso/ })).toHaveTextContent('2'),
    );
    expect(screen.getByRole('button', { name: /Anulados/ })).toHaveTextContent('0');
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 9');

    fireEvent.click(fallidos);

    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(
        expect.objectContaining({ estado: 'FALLIDO', page: 1, pageSize: 8 }),
      ),
    );
  });

  it('la cifra «En proceso» cuenta ENVIADO y PENDIENTE_ANCLAJE y abre esa misma lista (I-4)', async () => {
    listar.mockImplementation(async (filtros) => {
      if (filtros.pageSize === 1) {
        const total = filtros.estados?.includes('ENVIADO') ? 4 : 0;
        return { data: [], meta: { page: 1, pageSize: 1, total, totalPages: 0 } };
      }
      return {
        data: [
          recibo('ENVIADO', 0),
          recibo('ENVIADO', 1),
          recibo('PENDIENTE_ANCLAJE', 2),
          recibo('PENDIENTE_ANCLAJE', 3),
        ],
        meta: { page: filtros.page, pageSize: 8, total: 4, totalPages: 1 },
      };
    });
    montar();

    const cifra = await screen.findByRole('button', { name: /En proceso/ });
    await waitFor(() => expect(cifra).toHaveTextContent('4'));

    fireEvent.click(cifra);

    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          pageSize: 8,
          estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
        }),
      ),
    );
    expect(await screen.findByTestId('conteo-recibos')).toHaveTextContent('4 recibos');
    expect(screen.getAllByTestId(/^enlace-recibo-/)).toHaveLength(4);
  });

  it('lee «estados» de la URL y deja activa la cifra «En proceso»', async () => {
    conRecibos('ENVIADO', 'PENDIENTE_ANCLAJE');
    montar('/recibos?estados=ENVIADO,PENDIENTE_ANCLAJE');

    await waitFor(() =>
      expect(listar).toHaveBeenCalledWith(
        expect.objectContaining({ estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'], page: 1 }),
      ),
    );
    expect(screen.getByRole('button', { name: /En proceso/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('lista el recibo con su código enlazado al detalle y de 8 en 8', async () => {
    conRecibos('ANCLADO');
    montar();

    const codigo = await screen.findByRole('link', { name: 'RC-0123456789A0' });
    expect(codigo).toHaveAttribute('href', '/recibos/9b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d40');
    expect(screen.getByText(/Emitido el/)).toBeInTheDocument();
    expect(llamadasDeLista()).toHaveLength(1);
    expect(llamadasDeLista()[0]).toMatchObject({ page: 1, pageSize: 8 });
  });

  it('con un recibo en curso vuelve a pedir la lista a los 10 s (HU-24)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    listar.mockClear();
    conRecibos('ANCLADO', 'ENVIADO');
    montar();
    await screen.findByText('2 recibos');
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    expect(llamadasDeLista()).toHaveLength(2);
  });

  it('con todos los recibos resueltos no vuelve a pedir la lista', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    listar.mockClear();
    conRecibos('ANCLADO', 'FALLIDO', 'ANULADO');
    montar();
    await screen.findByText('3 recibos');
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(llamadasDeLista()).toHaveLength(1);
  });
});

describe('RecibosPage — fila en el teléfono (D2)', () => {
  it('conserva la identidad con el código y deja tres celdas', async () => {
    conRecibos('ANCLADO');
    montar();

    const enlace = await screen.findByTestId('enlace-recibo-RC-0123456789A0');
    const fila = enlace.closest('tr') as HTMLElement;
    const celdas = [...fila.children] as HTMLElement[];
    const visibles = celdas.filter((celda) => !celda.className.includes('hidden'));

    expect(visibles).toHaveLength(3);
    expect(visibles[0]).toHaveClass('w-full');
    expect(visibles[0]).toHaveTextContent('RC-0123456789A0');
    expect(enlace.closest('[title]')).toHaveAttribute('title', 'RC-0123456789A0');
    expect(visibles[1]).toHaveTextContent('Verificable');
    expect(visibles[2]).toHaveTextContent('Ver detalle');
  });
});
