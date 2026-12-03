import type { ClienteDetalle, Rol, SolicitudTitular } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '@/features/clientes/api';
import { useAuthStore } from '@/lib/auth-store';

import { titularesApi } from '../api';
import { SolicitudesTitularPage } from './SolicitudesTitularPage';

vi.mock('../api', () => ({
  titularesApi: {
    listar: vi.fn(),
    crear: vi.fn(),
    resolver: vi.fn(),
    exportacion: vi.fn(),
  },
}));
vi.mock('@/features/clientes/api', () => ({ clientesApi: { obtener: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const AHORA = new Date('2026-12-02T15:00:00.000Z');

const VENCIDA: SolicitudTitular = {
  id: '11111111-1111-4111-8111-111111111111',
  clienteId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  clienteNombre: 'Ana Pérez',
  tipo: 'RECTIFICACION',
  recibidaEn: '2026-11-20T15:00:00.000Z',
  venceEn: '2026-11-30T15:00:00.000Z',
  estado: 'PENDIENTE',
  resueltaEn: null,
  resueltaPorId: null,
  nota: null,
  porVencer: true,
};

const POR_VENCER: SolicitudTitular = {
  id: '22222222-2222-4222-8222-222222222222',
  clienteId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  clienteNombre: 'Luis Mora',
  tipo: 'ACCESO',
  recibidaEn: '2026-11-24T15:00:00.000Z',
  venceEn: '2026-12-04T15:00:00.000Z',
  estado: 'PENDIENTE',
  resueltaEn: null,
  resueltaPorId: null,
  nota: null,
  porVencer: true,
};

const ELIMINACION: SolicitudTitular = {
  id: '33333333-3333-4333-8333-333333333333',
  clienteId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  clienteNombre: 'Carlos Ruiz',
  tipo: 'ELIMINACION',
  recibidaEn: '2026-12-01T15:00:00.000Z',
  venceEn: '2026-12-11T15:00:00.000Z',
  estado: 'PENDIENTE',
  resueltaEn: null,
  resueltaPorId: null,
  nota: null,
  porVencer: false,
};

const RESUELTA: SolicitudTitular = {
  id: '44444444-4444-4444-8444-444444444444',
  clienteId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  clienteNombre: 'Luis Mora',
  tipo: 'ACCESO',
  recibidaEn: '2026-11-18T15:00:00.000Z',
  venceEn: '2026-11-28T15:00:00.000Z',
  estado: 'RESUELTA',
  resueltaEn: '2026-11-27T15:00:00.000Z',
  resueltaPorId: '99999999-9999-4999-8999-999999999999',
  nota: 'Se entregaron sus datos.',
  porVencer: false,
};

const CLIENTE_CARLOS: ClienteDetalle = {
  id: ELIMINACION.clienteId,
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Carlos',
  apellidos: 'Ruiz',
  email: 'carlos@example.com',
  activo: true,
  tienePolizas: false,
  cuenta: null,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

function montar(rol: Rol = 'ADMIN') {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '99999999-9999-4999-8999-999999999999',
      email: `${rol.toLowerCase()}@oasis.com`,
      nombre: 'Ada Admin',
      rol,
      clienteId: null,
    },
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <SolicitudesTitularPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
  vi.mocked(titularesApi.listar).mockResolvedValue({
    data: [POR_VENCER, ELIMINACION, RESUELTA, VENCIDA],
  });
  vi.mocked(titularesApi.resolver).mockResolvedValue({ ...VENCIDA, estado: 'RESUELTA' });
  vi.mocked(clientesApi.obtener).mockResolvedValue(CLIENTE_CARLOS);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('SolicitudesTitularPage', () => {
  it('ordena por vencimiento y distingue en texto la que vence de la ya vencida', async () => {
    montar();

    const pendientes = await screen.findByRole('list', { name: 'Solicitudes pendientes' });
    const filas = within(pendientes).getAllByRole('listitem');
    expect(filas[0]).toHaveTextContent('Ana Pérez');
    expect(filas[1]).toHaveTextContent('Luis Mora');
    expect(within(filas[0]).getByText('Venció hace 2 días')).toHaveAttribute('data-plazo', 'error');
    expect(within(filas[1]).getByText('Vence en 2 días')).toHaveAttribute('data-plazo', 'aviso');
  });

  it('«Anonimizar» no se habilita hasta escribir la identificación exacta del titular', async () => {
    montar('ADMIN');

    fireEvent.click(
      within(await screen.findByRole('listitem', { name: /Carlos Ruiz/ })).getByRole('button', {
        name: 'Anonimizar',
      }),
    );

    const dialogo = await screen.findByRole('dialog', { name: 'Anonimizar los datos del titular' });
    const confirmar = within(dialogo).getByTestId('confirmar-anonimizar');
    expect(confirmar).toBeDisabled();

    fireEvent.change(within(dialogo).getByLabelText('Nota de la resolución'), {
      target: { value: 'Eliminación solicitada por el titular' },
    });
    fireEvent.change(within(dialogo).getByLabelText('Identificación del titular'), {
      target: { value: '171003406' },
    });
    expect(confirmar).toBeDisabled();

    fireEvent.change(within(dialogo).getByLabelText('Identificación del titular'), {
      target: { value: '1710034065' },
    });
    await waitFor(() => expect(confirmar).toBeEnabled());

    fireEvent.click(confirmar);
    await waitFor(() =>
      expect(titularesApi.resolver).toHaveBeenCalledWith(ELIMINACION.id, {
        nota: 'Eliminación solicitada por el titular',
      }),
    );
  });

  it('el OPERADOR no ve «Anonimizar» en una solicitud de eliminación', async () => {
    montar('OPERADOR');

    const eliminacion = await screen.findByRole('listitem', { name: /Carlos Ruiz/ });
    expect(
      within(eliminacion).queryByRole('button', { name: 'Anonimizar' }),
    ).not.toBeInTheDocument();
    expect(within(eliminacion).getByText(/Solo el administrador/)).toBeInTheDocument();
  });

  it('solo la ACCESO resuelta ofrece descargar los datos del titular', async () => {
    montar();

    const resuelta = await screen.findByRole('listitem', { name: /Luis Mora, resuelta/ });
    expect(within(resuelta).getByRole('button', { name: 'Descargar datos' })).toBeInTheDocument();
    expect(
      within(await screen.findByRole('listitem', { name: /Ana Pérez/ })).queryByRole('button', {
        name: 'Descargar datos',
      }),
    ).not.toBeInTheDocument();
    expect(
      within(await screen.findByRole('listitem', { name: /Carlos Ruiz/ })).queryByRole('button', {
        name: 'Descargar datos',
      }),
    ).not.toBeInTheDocument();
  });

  it('marca resuelta una solicitud con su nota', async () => {
    montar();

    fireEvent.click(
      within(await screen.findByRole('listitem', { name: /Luis Mora, pendiente/ })).getByRole(
        'button',
        { name: 'Marcar resuelta' },
      ),
    );
    const dialogo = await screen.findByRole('dialog', { name: 'Resolver la solicitud' });
    const confirmar = within(dialogo).getByTestId('confirmar-resolver');
    expect(confirmar).toBeDisabled();

    fireEvent.change(within(dialogo).getByLabelText('Nota de la resolución'), {
      target: { value: 'Datos entregados al titular' },
    });
    fireEvent.click(confirmar);

    await waitFor(() =>
      expect(titularesApi.resolver).toHaveBeenCalledWith(POR_VENCER.id, {
        nota: 'Datos entregados al titular',
      }),
    );
  });

  it('la eliminación no ofrece «Marcar resuelta»: solo se anonimiza', async () => {
    montar();

    const eliminacion = await screen.findByRole('listitem', { name: /Carlos Ruiz/ });
    expect(
      within(eliminacion).queryByRole('button', { name: 'Marcar resuelta' }),
    ).not.toBeInTheDocument();
    expect(within(eliminacion).getByRole('button', { name: 'Anonimizar' })).toBeInTheDocument();
  });
});
