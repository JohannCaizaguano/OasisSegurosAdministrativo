import type { Aseguradora, Cliente, Poliza, Ramo, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PolizasPage } from './PolizasPage';
import { clientesApi } from '@/features/clientes/api';
import { dashboardApi } from '@/features/dashboard/api';
import type { IndicadoresPersonal } from '@oasis/shared';
import { polizasApi, type FiltrosPolizas } from '../api';

vi.mock('../api', () => ({
  polizasApi: {
    listar: vi.fn(),
    crear: vi.fn(),
    actualizar: vi.fn(),
    cambiarEstado: vi.fn(),
    aseguradoras: vi.fn(),
    ramos: vi.fn(),
    cuotas: vi.fn(),
    definirCuotas: vi.fn(),
  },
}));

vi.mock('@/features/clientes/api', () => ({
  clientesApi: { listar: vi.fn(), obtener: vi.fn() },
}));

vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { indicadores: vi.fn() },
}));

const listar = vi.mocked(polizasApi.listar);
const cambiarEstado = vi.mocked(polizasApi.cambiarEstado);
const aseguradoras = vi.mocked(polizasApi.aseguradoras);
const ramos = vi.mocked(polizasApi.ramos);
const listarClientes = vi.mocked(clientesApi.listar);

const CLIENTE_ID = '33333333-3333-4333-8333-333333333333';
const ASEGURADORA_ID = '44444444-4444-4444-8444-444444444444';
const RAMO_ID = '66666666-6666-4666-8666-666666666666';
const POLIZA_ID = '55555555-5555-4555-8555-555555555555';

const POLIZA: Poliza = {
  id: POLIZA_ID,
  numero: 'POL-0001',
  clienteId: CLIENTE_ID,
  aseguradoraId: ASEGURADORA_ID,
  ramoId: RAMO_ID,
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  saldo: '518.40',
  cobertura: null,
  condiciones: null,
  fechaInicio: '2026-01-01',
  fechaFin: '2026-12-31',
  estado: 'VIGENTE',
  clienteNombre: 'Ana Pérez',
  aseguradoraNombre: 'Aseguradora del Pacífico C.A.',
  tienePagosValidados: false,
  enMora: false,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};

const CLIENTE: Cliente = {
  id: CLIENTE_ID,
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@example.com',
  activo: true,
  tienePolizas: false,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const ASEGURADORA: Aseguradora = {
  id: ASEGURADORA_ID,
  nombre: 'Aseguradora del Pacífico C.A.',
  ruc: '1790012345001',
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const RAMO: Ramo = { id: RAMO_ID, codigo: 'VEHICULOS', nombre: 'Vehículos' };

function paginada<T>(items: T[], meta: Partial<RespuestaPaginada<T>['meta']> = {}) {
  return {
    data: items,
    meta: { page: 1, pageSize: 8, total: items.length, totalPages: 1, ...meta },
  };
}

let queryClientActual: QueryClient | null = null;

function ultimaConsultaPrincipal(): FiltrosPolizas | undefined {
  return listar.mock.calls
    .map(([filtros]) => filtros)
    .filter((filtros): filtros is FiltrosPolizas => filtros?.pageSize === 8)
    .at(-1);
}

function montar(ruta = '/polizas') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  queryClientActual = queryClient;
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ruta]}>
        <PolizasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function abrirMenuPoliza(poliza: Poliza) {
  const boton = screen.getByTestId(`menu-poliza-${poliza.id}`);
  fireEvent.pointerDown(boton, { button: 0 });
  fireEvent.click(boton);
}

function elegirEnSelect(etiqueta: string, opcion: string) {
  const disparador = screen.getByLabelText(etiqueta);
  fireEvent.pointerDown(disparador, { button: 0, ctrlKey: false });
  fireEvent.click(disparador);
  return screen.findByRole('option', { name: opcion }).then((elemento) => {
    fireEvent.click(elemento);
  });
}

function elegirCliente(nombre: string) {
  const cliente = screen.getByRole('combobox', { name: 'Cliente' });
  fireEvent.focus(cliente);
  fireEvent.change(cliente, { target: { value: nombre } });
  return screen.findByRole('option', { name: new RegExp(nombre) }).then(() => {
    fireEvent.keyDown(cliente, { key: 'ArrowDown' });
    fireEvent.keyDown(cliente, { key: 'Enter' });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  listar.mockResolvedValue(paginada([POLIZA]));
  aseguradoras.mockResolvedValue(paginada([ASEGURADORA]));
  ramos.mockResolvedValue([RAMO]);
  listarClientes.mockResolvedValue(paginada([CLIENTE]));
  vi.mocked(polizasApi.cuotas).mockResolvedValue([]);
  vi.mocked(clientesApi.obtener).mockResolvedValue({ ...CLIENTE, cuenta: null });
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    polizas: { vigentes: 12, enMora: 2, primaVigente: '18400.00', clientesActivos: 9 },
  } as IndicadoresPersonal);
});

afterEach(() => {
  cleanup();
  queryClientActual?.clear();
  queryClientActual = null;
});

describe('PolizasPage', () => {
  it('el número de la póliza enlaza a su detalle (HU-51)', async () => {
    listar.mockResolvedValue(paginada([POLIZA]));
    montar();

    expect(await screen.findByRole('link', { name: 'POL-0001' })).toHaveAttribute(
      'href',
      `/polizas/${POLIZA_ID}`,
    );
  });

  it('lee el ramo de la URL y lo pasa al API (HU-30)', async () => {
    montar(`/polizas?ramoId=${RAMO_ID}`);

    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ ramoId: RAMO_ID }));
    expect(screen.getByText('Ramo: filtrado')).toBeInTheDocument();
  });

  it('muestra el listado paginado con 8 filas por página', async () => {
    listar.mockResolvedValue(paginada([POLIZA], { total: 45, totalPages: 6 }));
    montar();

    expect(await screen.findByText('POL-0001')).toBeInTheDocument();
    expect(ultimaConsultaPrincipal()).toMatchObject({ page: 1, pageSize: 8 });
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toBeEnabled();
  });

  it('la paginación muestra el rango de filas que se está viendo', async () => {
    listar.mockImplementation((filtros = {}) =>
      Promise.resolve(paginada([POLIZA], { page: filtros.page ?? 1, total: 16, totalPages: 2 })),
    );
    montar();
    await screen.findByText('POL-0001');

    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–8 de 16');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    expect(await screen.findByText(/Mostrando/)).toHaveTextContent('Mostrando 9–16 de 16');
  });

  it('el encabezado Vigencia alterna el orden con aria-sort', async () => {
    montar();
    await screen.findByText('POL-0001');

    expect(screen.getByRole('columnheader', { name: /Vigencia/ })).toHaveAttribute(
      'aria-sort',
      'none',
    );

    fireEvent.click(screen.getByRole('button', { name: /Vigencia/ }));
    await waitFor(() =>
      expect(screen.getByRole('columnheader', { name: /Vigencia/ })).toHaveAttribute(
        'aria-sort',
        'ascending',
      ),
    );
    expect(ultimaConsultaPrincipal()).toMatchObject({ orden: 'fechaFinAsc' });

    fireEvent.click(screen.getByRole('button', { name: /Vigencia/ }));
    await waitFor(() =>
      expect(screen.getByRole('columnheader', { name: /Vigencia/ })).toHaveAttribute(
        'aria-sort',
        'descending',
      ),
    );
    expect(ultimaConsultaPrincipal()).toMatchObject({ orden: 'fechaFinDesc', page: 1 });
  });

  it('el icono de Vigencia indica la dirección del orden', async () => {
    montar();
    await screen.findByText('POL-0001');
    const encabezado = () => screen.getByRole('columnheader', { name: /Vigencia/ });

    expect(encabezado()).toHaveAttribute('scope', 'col');
    expect(encabezado().querySelector('.lucide-arrow-up-down')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Vigencia/ }));
    await waitFor(() => expect(encabezado()).toHaveAttribute('aria-sort', 'ascending'));
    expect(encabezado().querySelector('.lucide-arrow-up')).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Vigencia/ }));
    await waitFor(() => expect(encabezado()).toHaveAttribute('aria-sort', 'descending'));
    expect(encabezado().querySelector('.lucide-arrow-down')).toHaveAttribute('aria-hidden', 'true');
  });

  it('muestra el estado de la póliza con su insignia', async () => {
    montar();
    await screen.findByText('POL-0001');

    const fila = screen.getByRole('row', { name: /POL-0001/ });
    expect(within(fila).getByText('Vigente')).toHaveAttribute('data-estado', 'VIGENTE');
  });

  it('pinta el ramo, la aseguradora, la prima y el plazo de la vigencia', async () => {
    montar();
    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;

    expect(within(fila).getByRole('img', { name: 'Vehículos' })).toBeInTheDocument();
    expect(within(fila).getByText('Aseguradora del Pacífico C.A.')).toBeInTheDocument();
    expect(within(fila).getAllByText('$1.500,50')).toHaveLength(2);
    expect(within(fila).getAllByText(/Vence|Venció/)).toHaveLength(2);
  });

  it('muestra el saldo pendiente de la póliza en cifras tabulares (HU-15)', async () => {
    montar();
    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;

    expect(within(fila).getByText('$518,40')).toHaveClass('cifra');
    expect(within(fila).getByText(/Saldo \$518,40/)).toBeInTheDocument();
  });

  it('la identidad muestra las iniciales del cliente en un círculo', async () => {
    montar();
    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;

    expect(within(fila).getByText('AP')).toHaveClass('rounded-full');
    expect(within(fila).getByText('Ana Pérez')).toBeInTheDocument();
  });

  it('oculta aseguradora a 980 px, ramo y prima a 760 px y la vigencia en el teléfono', async () => {
    montar();
    await screen.findByText('POL-0001');

    const aseguradora = screen.getByRole('columnheader', { name: 'Aseguradora' });
    expect(aseguradora).toHaveClass('hidden');
    expect(aseguradora).toHaveClass('min-[980px]:table-cell');

    expect(screen.getByRole('columnheader', { name: 'Ramo' })).toHaveClass('riel:table-cell');
    expect(screen.getByRole('columnheader', { name: 'Prima' })).toHaveClass('riel:table-cell');

    // La vigencia solo cabe en el escritorio: en el teléfono quedan identidad, estado y acción.
    const vigencia = screen.getByRole('columnheader', { name: /Vigencia/ });
    expect(vigencia).toHaveClass('hidden');
    expect(vigencia).toHaveClass('riel:table-cell');

    const fila = screen.getByText('POL-0001').closest('tr') as HTMLElement;
    const celdas = [...fila.children] as HTMLElement[];
    const visibles = celdas.filter((celda) => !celda.className.includes('hidden'));

    expect(visibles).toHaveLength(3);
    expect(visibles[0]).toHaveClass('w-full');
    expect(visibles[1]).toHaveTextContent('Vigente');
    expect(visibles[2]).toHaveTextContent('Cuotas');
  });

  it('la franja filtra por estado con los conteos reales, sin cifra de noche', async () => {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        const total = filtros.estado === 'VIGENTE' ? 12 : filtros.estado === 'VENCIDA' ? 3 : 2;
        return Promise.resolve(paginada([], { pageSize: 1, total, totalPages: total }));
      }
      return Promise.resolve(paginada([POLIZA]));
    });
    montar();
    await screen.findByText('POL-0001');

    expect(screen.getByRole('button', { name: 'Vigentes 12' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vencidas 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Canceladas 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /En mora/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Vencidas 3' }));

    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'VENCIDA', page: 1 }),
    );
    expect(screen.getByRole('button', { name: 'Vencidas 3' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Vencidas 3' }));

    await waitFor(() => {
      expect(ultimaConsultaPrincipal()?.estado).toBeUndefined();
      expect(ultimaConsultaPrincipal()).toMatchObject({ page: 1 });
    });
  });

  it('cambiar de cifra vuelve a la página 1', async () => {
    listar.mockImplementation((filtros = {}) =>
      Promise.resolve(paginada([POLIZA], { page: filtros.page ?? 1, total: 16, totalPages: 2 })),
    );
    montar();
    await screen.findByText('POL-0001');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ page: 2 }));

    fireEvent.click(screen.getByRole('button', { name: 'Canceladas 16' }));

    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ page: 1 }));
  });

  it('los filtros de cliente, aseguradora y estado envían sus parámetros', async () => {
    montar();
    await screen.findByText('POL-0001');

    await elegirCliente('Ana Pérez');

    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ clienteId: CLIENTE_ID, page: 1 }),
    );

    await elegirEnSelect('Aseguradora', 'Aseguradora del Pacífico C.A.');
    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ aseguradoraId: ASEGURADORA_ID }),
    );

    await elegirEnSelect('Estado', 'Vencida');
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'VENCIDA' }));
    expect(screen.getByRole('button', { name: 'Vencidas 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('"Limpiar filtros" vacía el combobox y restablece los parámetros', async () => {
    montar();
    await screen.findByText('POL-0001');

    await elegirCliente('Ana Pérez');
    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({ clienteId: CLIENTE_ID, page: 1 }),
    );

    await elegirEnSelect('Estado', 'Cancelada');
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ estado: 'CANCELADA' }));

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar todo' }));

    expect(screen.getByRole('combobox', { name: 'Cliente' })).toHaveValue('');
    await waitFor(() => {
      const ultima = ultimaConsultaPrincipal();
      expect(ultima).toMatchObject({ page: 1, orden: 'recientes' });
      expect(ultima?.clienteId).toBeUndefined();
      expect(ultima?.estado).toBeUndefined();
    });
  });

  it('una póliza con cuotas vencidas muestra «En mora» junto a su estado (RN-16)', async () => {
    listar.mockResolvedValue(paginada([{ ...POLIZA, enMora: true }]));
    montar();

    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;
    expect(within(fila).getByText('Vigente')).toBeInTheDocument();
    expect(within(fila).getByText('En mora')).toBeInTheDocument();
  });

  it('una póliza al día no muestra «En mora»', async () => {
    montar();
    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;
    expect(within(fila).queryByText('En mora')).not.toBeInTheDocument();
  });

  it('el botón Cuotas abre el plan de la póliza, también si ya no está vigente', async () => {
    listar.mockResolvedValue(paginada([{ ...POLIZA, estado: 'CANCELADA' }]));
    montar();

    fireEvent.click(await screen.findByRole('button', { name: 'Plan de cuotas de POL-0001' }));

    expect(
      await screen.findByRole('dialog', { name: /Plan de cuotas · POL-0001/ }),
    ).toBeInTheDocument();
    expect(polizasApi.cuotas).toHaveBeenCalledWith(POLIZA_ID);
  });

  it('una póliza cancelada no ofrece acciones de fila', async () => {
    listar.mockResolvedValue(paginada([{ ...POLIZA, estado: 'CANCELADA' }]));
    montar();
    await screen.findByText('POL-0001');

    expect(screen.queryByTestId(`menu-poliza-${POLIZA_ID}`)).not.toBeInTheDocument();
  });

  it('una póliza no vigente explica que es de solo lectura; la vigente no', async () => {
    listar.mockResolvedValue(paginada([{ ...POLIZA, estado: 'VENCIDA' }]));
    const { unmount } = montar();
    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;
    const explicacion = within(fila).getByText(/^Solo lectura/);
    expect(explicacion).toHaveTextContent('Solo lectura: la póliza ya no está vigente');
    // Nunca recortada ni apilada en una columna estrecha: la frase larga es solo para lectores.
    expect(explicacion).toHaveClass('text-caption');
    expect(explicacion).toHaveClass('whitespace-nowrap');
    expect(explicacion).not.toHaveClass('truncate');
    unmount();

    listar.mockResolvedValue(paginada([POLIZA]));
    montar();
    await screen.findByText('POL-0001');
    expect(screen.queryByText(/solo lectura/i)).not.toBeInTheDocument();
  });

  it('el combobox de Nueva póliza nace vacío cada vez que se abre el diálogo', async () => {
    montar();
    await screen.findByText('POL-0001');

    fireEvent.click(screen.getByTestId('boton-nueva-poliza'));
    const dialogo = await screen.findByRole('dialog', { name: 'Nueva póliza' });
    const combobox = within(dialogo).getByRole('combobox', { name: 'Cliente' });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: 'ana' } });
    await screen.findByRole('option', { name: /Ana Pérez/ });
    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    fireEvent.keyDown(combobox, { key: 'Enter' });
    expect(combobox).toHaveValue('Ana Pérez');

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Nueva póliza' })).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByTestId('boton-nueva-poliza'));
    const dialogoNuevo = await screen.findByRole('dialog', { name: 'Nueva póliza' });
    expect(within(dialogoNuevo).getByRole('combobox', { name: 'Cliente' })).toHaveValue('');
  });

  it('Escape cierra la lista del combobox sin cerrar el diálogo', async () => {
    montar();
    await screen.findByText('POL-0001');

    fireEvent.click(screen.getByTestId('boton-nueva-poliza'));
    const dialogo = await screen.findByRole('dialog', { name: 'Nueva póliza' });

    const combobox = within(dialogo).getByRole('combobox', { name: 'Cliente' });
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: 'ana' } });
    await screen.findByRole('option', { name: /Ana Pérez/ });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(combobox, { key: 'Escape' });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Nueva póliza' })).toBeInTheDocument();
  });

  it('cancelar póliza pide confirmación y llama al endpoint', async () => {
    cambiarEstado.mockResolvedValue({ ...POLIZA, estado: 'CANCELADA' });
    montar();
    await screen.findByText('POL-0001');

    abrirMenuPoliza(POLIZA);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Cancelar póliza' }));

    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByRole('heading', { name: 'Cancelar póliza' })).toBeInTheDocument();
    expect(within(dialogo).getByText(/definitiva/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirmar-accion-poliza'));

    await waitFor(() =>
      expect(cambiarEstado).toHaveBeenCalledWith(POLIZA.id, { estado: 'CANCELADA' }),
    );
  });
});

describe('PolizasPage — contexto de la lista', () => {
  function conConteos() {
    listar.mockImplementation((filtros = {}) => {
      if (filtros.pageSize === 1) {
        const total = filtros.estado === 'VIGENTE' ? 12 : filtros.estado === 'VENCIDA' ? 3 : 1;
        return Promise.resolve(paginada([], { pageSize: 1, total, totalPages: total }));
      }
      return Promise.resolve(paginada([POLIZA]));
    });
  }

  it('el encabezado resume la cartera y la franja suma la prima vigente y la mora', async () => {
    conConteos();
    montar();
    await screen.findByText('POL-0001');

    expect(await screen.findByText('16 pólizas · 12 vigentes')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveAccessibleDescription(
        '$18.400,00 en primas · 2 en mora',
      ),
    );
    expect(screen.getByRole('button', { name: 'Vencidas 3' })).toHaveAccessibleDescription(
      '19 % del total',
    );
  });

  it('con un filtro de cliente la franja no muestra cifras globales', async () => {
    conConteos();
    montar();
    await screen.findByText('POL-0001');

    await elegirCliente('Ana Pérez');
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ clienteId: CLIENTE_ID }));
    expect(screen.getByRole('button', { name: 'Vigentes 12' })).not.toHaveAccessibleDescription(
      /primas/,
    );
    expect(
      await screen.findByRole('button', { name: 'Quitar filtro Cliente: Ana Pérez' }),
    ).toBeInTheDocument();
  });

  it('la vigencia muestra una barra fina de lo transcurrido', async () => {
    montar();
    const fila = (await screen.findByText('POL-0001')).closest('tr') as HTMLElement;

    const barra = fila.querySelector('[data-transcurso]') as HTMLElement;
    expect(barra).toHaveAttribute('aria-hidden', 'true');
    expect(barra.firstElementChild).toHaveAttribute('style', expect.stringMatching(/width: \d/));
  });

  it('un chip de estado quita solo ese filtro', async () => {
    montar();
    await screen.findByText('POL-0001');

    await elegirEnSelect('Estado', 'Cancelada');
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar filtro Estado: Cancelada' }));

    await waitFor(() => expect(ultimaConsultaPrincipal()?.estado).toBeUndefined());
  });
});

describe('PolizasPage — vencimiento (HU-67)', () => {
  it('lee ?venceEnDias=30 desde la URL y lo envía al API', async () => {
    montar('/polizas?venceEnDias=30');
    await screen.findByText('POL-0001');

    expect(ultimaConsultaPrincipal()).toMatchObject({ venceEnDias: 30, page: 1 });
    expect(
      screen.getByRole('button', { name: 'Quitar filtro Vencimiento: Por vencer en 30 días' }),
    ).toBeInTheDocument();
  });

  it('permite filtrar por 60 días y por rango de vencimiento', async () => {
    montar();
    await screen.findByText('POL-0001');

    await elegirEnSelect('Vencimiento', 'Por vencer en 60 días');
    await waitFor(() => expect(ultimaConsultaPrincipal()).toMatchObject({ venceEnDias: 60 }));

    fireEvent.change(screen.getByLabelText('Vence desde'), { target: { value: '2026-06-01' } });
    fireEvent.change(screen.getByLabelText('Vence hasta'), { target: { value: '2026-06-30' } });
    await waitFor(() =>
      expect(ultimaConsultaPrincipal()).toMatchObject({
        venceDesde: '2026-06-01',
        venceHasta: '2026-06-30',
      }),
    );
    expect(ultimaConsultaPrincipal()?.venceEnDias).toBeUndefined();
  });

  it('muestra «Vence hoy» y «En 12 días» según diasParaVencer en pólizas vigentes', async () => {
    listar.mockResolvedValue(
      paginada([
        { ...POLIZA, id: 'p-hoy', numero: 'POL-2026-00001', diasParaVencer: 0 },
        { ...POLIZA, id: 'p-12', numero: 'POL-2026-00002', diasParaVencer: 12 },
      ]),
    );
    montar();

    const filaHoy = (await screen.findByText('POL-2026-00001')).closest('tr') as HTMLElement;
    const fila12 = screen.getByText('POL-2026-00002').closest('tr') as HTMLElement;
    expect(within(filaHoy).getAllByText('Vence hoy').length).toBeGreaterThan(0);
    expect(within(fila12).getAllByText('En 12 días').length).toBeGreaterThan(0);
  });
});
