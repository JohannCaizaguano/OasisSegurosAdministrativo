import type { Cliente, FiltroEstadoCliente, Poliza, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { formatearFecha } from '@/lib/format';

import { polizasApi } from '@/features/polizas/api';

import { ClientesPage } from './ClientesPage';
import { clientesApi, type FiltrosClientes } from '../api';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../api', () => ({
  clientesApi: {
    listar: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    desactivar: vi.fn(),
    reactivar: vi.fn(),
  },
}));

vi.mock('@/features/polizas/api', () => ({ polizasApi: { listar: vi.fn() } }));

const listar = vi.mocked(clientesApi.listar);
const listarPolizas = vi.mocked(polizasApi.listar);
const crear = vi.mocked(clientesApi.crear);
const actualizar = vi.mocked(clientesApi.actualizar);
const desactivar = vi.mocked(clientesApi.desactivar);

const CLIENTE: Cliente = {
  id: '33333333-3333-3333-3333-333333333333',
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@example.com',
  telefono: '0999999999',
  activo: true,
  tienePolizas: false,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const EMPRESA: Cliente = {
  ...CLIENTE,
  id: '44444444-4444-4444-4444-444444444444',
  tipoIdentificacion: 'RUC',
  identificacion: '1790012345001',
  nombres: undefined,
  apellidos: undefined,
  razonSocial: 'Transportes Ilaló S.A.',
  email: 'logistica@ilalo.example',
  telefono: undefined,
};

const CON_POLIZAS: Cliente = {
  ...CLIENTE,
  id: '55555555-5555-5555-5555-555555555555',
  nombres: 'Luis',
  apellidos: 'Mora',
  tienePolizas: true,
};

const POLIZA_DE_LUIS: Poliza = {
  id: '66666666-6666-6666-6666-666666666666',
  numero: 'VEH-2026-0001',
  clienteId: CON_POLIZAS.id,
  aseguradoraId: '77777777-7777-7777-7777-777777777777',
  ramoId: '88888888-8888-8888-8888-888888888888',
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  saldo: '1500.50',
  cobertura: null,
  condiciones: null,
  fechaInicio: '2026-01-01',
  fechaFin: '2099-12-31',
  estado: 'VIGENTE',
  clienteNombre: 'Luis Mora',
  aseguradoraNombre: 'Seguros Unidos',
  tienePagosValidados: false,
  enMora: true,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};

const CONTEO: Record<FiltroEstadoCliente, number> = { TODOS: 16, ACTIVOS: 12, INACTIVOS: 4 };

function respuesta(
  items: Cliente[],
  meta: Partial<RespuestaPaginada<Cliente>['meta']> = {},
): RespuestaPaginada<Cliente> {
  return {
    data: items,
    meta: { page: 1, pageSize: 8, total: items.length, totalPages: 1, ...meta },
  };
}

function conteo(estado: FiltroEstadoCliente = 'TODOS'): RespuestaPaginada<Cliente> {
  return respuesta([], { pageSize: 1, total: CONTEO[estado], totalPages: CONTEO[estado] });
}

function ultimaConsultaPrincipal(): FiltrosClientes | undefined {
  return listar.mock.calls
    .map(([filtros]) => filtros)
    .filter((filtros) => filtros?.pageSize === 8)
    .at(-1);
}

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <ClientesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function abrirMenuCliente(cliente: Cliente) {
  const boton = screen.getByTestId(`menu-cliente-${cliente.id}`);
  fireEvent.pointerDown(boton, { button: 0 });
  fireEvent.click(boton);
}

function llenarCliente(identificacion: string) {
  fireEvent.change(screen.getByLabelText('Identificación'), {
    target: { value: identificacion },
  });
  fireEvent.change(screen.getByLabelText('Nombres'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByLabelText('Apellidos'), { target: { value: 'Pérez' } });
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'ana@example.com' },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  listar.mockImplementation((filtros = {}) => {
    if (filtros.pageSize === 1) {
      return Promise.resolve(conteo(filtros.estado));
    }
    return Promise.resolve(respuesta([CLIENTE]));
  });
});

afterEach(cleanup);

describe('ClientesPage', () => {
  it('muestra la fecha de registro', async () => {
    montar();

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('Registrado')).toBeInTheDocument();
    expect(screen.getByText(formatearFecha(CLIENTE.createdAt))).toBeInTheDocument();
  });

  it('muestra identificación duplicada en el campo', async () => {
    listar.mockResolvedValue(respuesta([]));
    crear.mockRejectedValue(
      new ApiError(
        {
          statusCode: 409,
          code: 'CONFLICTO',
          message: 'Ya existe un cliente con esa identificación',
          details: { campo: 'identificacion', motivo: 'IDENTIFICACION_DUPLICADA' },
        },
        409,
      ),
    );
    montar();

    fireEvent.click(screen.getByTestId('boton-nuevo-cliente'));
    llenarCliente('1710034065');
    fireEvent.click(screen.getByTestId('boton-guardar-cliente'));

    expect(
      await screen.findByText('Ya existe un cliente con esa identificación'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Identificación')).toHaveAttribute('aria-invalid', 'true');
  });

  it('consulta con el estado Activos por defecto y lo cambia filtrando', async () => {
    montar();
    await screen.findByText('Ana Pérez');

    expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'ACTIVOS', page: 1, pageSize: 8 });

    const selectEstado = screen.getByLabelText('Estado');
    fireEvent.pointerDown(selectEstado, { button: 0, ctrlKey: false });
    fireEvent.click(selectEstado);
    fireEvent.click(await screen.findByRole('option', { name: 'Desactivados' }));

    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'INACTIVOS', page: 1 }),
    );
  });

  it('la búsqueda con debounce envía q y vuelve a la página 1', async () => {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        return Promise.resolve(conteo(filtros.estado));
      }
      return Promise.resolve(
        respuesta([CLIENTE], { page: filtros.page ?? 1, total: 45, totalPages: 6 }),
      );
    });
    montar();
    await screen.findByText('Ana Pérez');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ page: 2, pageSize: 8 }));

    fireEvent.change(screen.getByLabelText('Buscar clientes'), { target: { value: 'ana' } });

    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ page: 1, q: 'ana' }), {
      timeout: 2000,
    });
  });

  it('la franja pinta los conteos reales y filtra por estado', async () => {
    montar();
    await screen.findByText('Ana Pérez');

    expect(screen.getByRole('button', { name: 'Total 16' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activos 12' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inactivos 4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activos 12' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Inactivos 4' }));

    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'INACTIVOS', page: 1 }),
    );
    expect(screen.getByRole('button', { name: 'Inactivos 4' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Activos 12' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Inactivos 4' }));

    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'TODOS', page: 1 }),
    );
  });

  it('cambiar de cifra vuelve a la página 1', async () => {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        return Promise.resolve(conteo(filtros.estado));
      }
      return Promise.resolve(
        respuesta([CLIENTE], { page: filtros.page ?? 1, total: 16, totalPages: 2 }),
      );
    });
    montar();
    await screen.findByText('Ana Pérez');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ page: 2 }));

    fireEvent.click(screen.getByRole('button', { name: 'Total 16' }));

    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ page: 1 }));
  });

  it('la paginación muestra el rango de 8 filas por página', async () => {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        return Promise.resolve(conteo(filtros.estado));
      }
      return Promise.resolve(
        respuesta([CLIENTE], { page: filtros.page ?? 1, total: 16, totalPages: 2 }),
      );
    });
    montar();
    await screen.findByText('Ana Pérez');

    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 16');
    expect(ultimaConsultaPrincipal()).toMatchObject({ pageSize: 8 });

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    expect(await screen.findByText(/Mostrando/)).toHaveTextContent('Mostrando 9–16 de 16');
  });

  it('pinta el avatar círculo o cuadrado y las iniciales del cliente', async () => {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        return Promise.resolve(conteo(filtros.estado));
      }
      return Promise.resolve(respuesta([CLIENTE, EMPRESA]));
    });
    montar();

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('AP')).toHaveClass('rounded-full');
    expect(screen.getByText('TI')).toHaveClass('rounded-sm');
  });

  it('oculta contacto a 760 px y el alta a 980 px', async () => {
    montar();
    await screen.findByText('Ana Pérez');

    const contacto = screen.getByRole('columnheader', { name: 'Contacto' });
    expect(contacto).toHaveClass('hidden');
    expect(contacto).toHaveClass('riel:table-cell');
    expect(screen.getByRole('columnheader', { name: 'Pólizas' })).toHaveClass(
      'min-[980px]:table-cell',
    );
    expect(screen.getByRole('columnheader', { name: 'Registrado' })).toHaveClass(
      'min-[980px]:table-cell',
    );
  });

  it('una lista vacía por el filtro ofrece quitarlo', async () => {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        return Promise.resolve(conteo(filtros.estado));
      }
      return Promise.resolve(respuesta([]));
    });
    montar();

    expect(await screen.findByText('Sin clientes activos')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro' }));

    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'TODOS', page: 1 }),
    );
  });

  it('desactivar pide confirmación y llama al endpoint', async () => {
    desactivar.mockResolvedValue({ ...CLIENTE, activo: false });
    montar();
    await screen.findByText('Ana Pérez');

    abrirMenuCliente(CLIENTE);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Desactivar' }));

    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByText('Desactivar cliente')).toBeInTheDocument();
    expect(
      within(dialogo).getByText(/su historial de pólizas y pagos se conserva/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirmar-accion-cliente'));

    await waitFor(() => expect(desactivar).toHaveBeenCalledWith(CLIENTE.id));
  });

  it('muestra el 422 de identificación con pólizas en su campo', async () => {
    actualizar.mockRejectedValue(
      new ApiError(
        {
          statusCode: 422,
          code: 'REGLA_NEGOCIO',
          message: 'La identificación no se puede modificar porque el cliente tiene pólizas',
          details: { campo: 'identificacion', motivo: 'IDENTIFICACION_CON_POLIZAS' },
        },
        422,
      ),
    );
    montar();
    await screen.findByText('Ana Pérez');

    abrirMenuCliente(CLIENTE);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Editar' }));

    const identificacion = screen.getByLabelText('Identificación');
    fireEvent.change(identificacion, { target: { value: '3010034068' } });
    fireEvent.click(screen.getByTestId('boton-guardar-cliente'));

    expect(
      await screen.findByText(
        'La identificación no se puede modificar porque el cliente tiene pólizas',
      ),
    ).toBeInTheDocument();
    expect(identificacion).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('ClientesPage — fila en el teléfono (D2)', () => {
  it('mantiene la identidad a ancho completo y deja tres celdas', async () => {
    montar();
    const nombre = await screen.findByText('Ana Pérez');
    const fila = nombre.closest('tr') as HTMLElement;
    const celdas = [...fila.children] as HTMLElement[];

    const visibles = celdas.filter((celda) => !celda.className.includes('hidden'));
    expect(visibles).toHaveLength(3);
    expect(visibles[0]).toHaveClass('w-full');
    expect(visibles[0]).toHaveTextContent('Ana Pérez');
    expect(visibles[1]).toHaveTextContent('Activo');
    expect(visibles[2].querySelector('button')).toHaveAttribute(
      'aria-label',
      'Acciones de Ana Pérez',
    );
  });
});

describe('ClientesPage — contexto y fila desplegable', () => {
  function conLuis() {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        return Promise.resolve(conteo(filtros.estado));
      }
      return Promise.resolve(respuesta([CLIENTE, CON_POLIZAS]));
    });
    listarPolizas.mockResolvedValue({
      data: [POLIZA_DE_LUIS],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
  }

  it('el encabezado y la franja dan contexto con los conteos reales', async () => {
    montar();
    await screen.findByText('Ana Pérez');

    expect(await screen.findByText('16 clientes · 12 activos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activos 12' })).toHaveAccessibleDescription(
      '75 % del total',
    );
    expect(screen.getByRole('button', { name: 'Inactivos 4' })).toHaveAccessibleDescription(
      '25 % del total',
    );
  });

  it('el contacto lleva correo y teléfono, y el estado activo es un chip que se quita', async () => {
    montar();
    await screen.findByText('Ana Pérez');

    const fila = screen.getByText('Ana Pérez').closest('tr') as HTMLElement;
    expect(within(fila).getAllByText('ana@example.com').length).toBeGreaterThan(0);
    expect(within(fila).getByText('0999999999')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro Estado: Activos' }));
    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'TODOS', page: 1 }),
    );
  });

  it('la fila apila los ramos del cliente y su nombre lleva a su ficha', async () => {
    conLuis();
    montar();
    await screen.findByText('Luis Mora');

    expect(await screen.findByRole('img', { name: 'Vehículos' })).toBeInTheDocument();
    expect(listarPolizas).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: CON_POLIZAS.id }),
    );
    // Un cliente sin pólizas no consulta las suyas.
    expect(listarPolizas).not.toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: CLIENTE.id }),
    );

    expect(screen.getByRole('link', { name: 'Luis Mora' })).toHaveAttribute(
      'href',
      `/clientes/${CON_POLIZAS.id}`,
    );
  });
});
