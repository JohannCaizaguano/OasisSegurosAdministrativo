import type { Aseguradora, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { dashboardApi } from '@/features/dashboard/api';

import { AseguradorasPage } from './AseguradorasPage';
import { aseguradorasApi } from '../api';

vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { indicadores: vi.fn() } }));

vi.mock('../api', () => ({
  aseguradorasApi: {
    listar: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
  },
}));

const listar = vi.mocked(aseguradorasApi.listar);
const crear = vi.mocked(aseguradorasApi.crear);
const actualizar = vi.mocked(aseguradorasApi.actualizar);

const ASEGURADORA_ID = '44444444-4444-4444-4444-444444444444';

const ASEGURADORA: Aseguradora = {
  id: ASEGURADORA_ID,
  nombre: 'Aseguradora del Pacífico C.A.',
  ruc: '1790012345001',
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

function respuesta(items: Aseguradora[]): RespuestaPaginada<Aseguradora> {
  return {
    data: items,
    meta: { page: 1, pageSize: 20, total: items.length, totalPages: 1 },
  };
}

function montar(rol: 'ADMIN' | 'OPERADOR') {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '11111111-1111-1111-1111-111111111111',
      email: `${rol.toLowerCase()}@oasis.com`,
      rol,
      nombre: `Usuario ${rol}`,
      clienteId: null,
    },
  });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <AseguradorasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listar.mockResolvedValue(respuesta([ASEGURADORA]));
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    porAseguradora: [
      {
        id: ASEGURADORA_ID,
        nombre: 'Aseguradora del Pacífico C.A.',
        polizas: 4,
        primaVigente: '1250.00',
        pendiente: '300.00',
      },
    ],
  } as unknown as Awaited<ReturnType<typeof dashboardApi.indicadores>>);
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('AseguradorasPage', () => {
  it('cada fila muestra el monograma, el RUC y sus pólizas vigentes con la prima', async () => {
    montar('OPERADOR');

    const fila = await screen.findByRole('row', { name: /Aseguradora del Pacífico C.A./ });
    expect(fila).toHaveTextContent('AP');
    expect(fila).toHaveTextContent('1790012345001');
    await waitFor(() => expect(fila).toHaveTextContent('4 pólizas vigentes'));
    expect(fila).toHaveTextContent('$1.250,00');
  });

  it('usa la lista compartida y oculta la cartera en el teléfono', async () => {
    montar('ADMIN');
    await screen.findByText('Aseguradora del Pacífico C.A.');

    const tabla = screen.getByRole('table', { name: 'Aseguradoras' });
    expect(within(tabla).getByRole('columnheader', { name: 'Cartera vigente' })).toHaveClass(
      'hidden',
    );
    expect(within(tabla).getByRole('columnheader', { name: 'Desde' })).toHaveClass('hidden');
  });

  it('el operador ve el listado sin el botón Nueva', async () => {
    montar('OPERADOR');

    expect(await screen.findByText('Aseguradora del Pacífico C.A.')).toBeInTheDocument();
    expect(screen.queryByTestId('boton-nueva-aseguradora')).not.toBeInTheDocument();
  });

  it('el administrador edita el nombre de una aseguradora', async () => {
    actualizar.mockResolvedValue({ ...ASEGURADORA, nombre: 'Pacífico Seguros' });
    montar('ADMIN');
    await screen.findByText('Aseguradora del Pacífico C.A.');

    const boton = screen.getByTestId(`menu-aseguradora-${ASEGURADORA_ID}`);
    fireEvent.pointerDown(boton, { button: 0 });
    fireEvent.click(boton);
    fireEvent.click(await screen.findByText('Editar'));

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Pacífico Seguros' } });
    fireEvent.click(screen.getByTestId('boton-guardar-aseguradora'));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(ASEGURADORA_ID, {
        nombre: 'Pacífico Seguros',
        ruc: '1790012345001',
      }),
    );
  });

  it('muestra RUC duplicado en el campo', async () => {
    listar.mockResolvedValue(respuesta([]));
    crear.mockRejectedValue(
      new ApiError(
        {
          statusCode: 409,
          code: 'CONFLICTO',
          message: 'Ya existe una aseguradora con ese RUC',
          details: { campo: 'ruc', motivo: 'RUC_DUPLICADO' },
        },
        409,
      ),
    );
    montar('ADMIN');

    fireEvent.click(screen.getByTestId('boton-nueva-aseguradora'));
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Otra Aseguradora' } });
    fireEvent.change(screen.getByLabelText('RUC'), { target: { value: '1790012345001' } });
    fireEvent.click(screen.getByTestId('boton-guardar-aseguradora'));

    expect(await screen.findByText('Ya existe una aseguradora con ese RUC')).toBeInTheDocument();
    expect(screen.getByLabelText('RUC')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('AseguradorasPage · paginación', () => {
  it('pide 8 filas y muestra el rango que se está viendo', async () => {
    listar.mockResolvedValue({
      data: [ASEGURADORA],
      meta: { page: 1, pageSize: 8, total: 12, totalPages: 2 },
    });
    montar('ADMIN');

    await screen.findByText('Aseguradora del Pacífico C.A.');
    expect(listar).toHaveBeenCalledWith('', 1, 8);
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 12');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    await waitFor(() => expect(listar).toHaveBeenCalledWith('', 2, 8));
    expect(await screen.findByText(/Mostrando/)).toHaveTextContent('Mostrando 9–12 de 12');
  });
});
