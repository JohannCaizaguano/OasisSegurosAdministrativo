import type { Aseguradora, Cliente, Poliza, Ramo } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { clientesApi } from '@/features/clientes/api';

import { FormularioPoliza } from './FormularioPoliza';
import { polizasApi } from '../api';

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
  clientesApi: { listar: vi.fn() },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const crear = vi.mocked(polizasApi.crear);
const actualizar = vi.mocked(polizasApi.actualizar);
const aseguradoras = vi.mocked(polizasApi.aseguradoras);
const ramos = vi.mocked(polizasApi.ramos);
const listarClientes = vi.mocked(clientesApi.listar);
const toastError = vi.mocked(toast.error);

const CLIENTE_ID = '33333333-3333-4333-8333-333333333333';
const ASEGURADORA_ID = '44444444-4444-4444-8444-444444444444';
const RAMO_ID = '66666666-6666-4666-8666-666666666666';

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

const POLIZA: Poliza = {
  id: '55555555-5555-4555-8555-555555555555',
  numero: 'POL-0001',
  clienteId: CLIENTE_ID,
  aseguradoraId: ASEGURADORA_ID,
  ramoId: RAMO_ID,
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  saldo: '1500.50',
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

let queryClientActual: QueryClient | null = null;

function montar(poliza?: Poliza) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  queryClientActual = queryClient;
  render(
    <QueryClientProvider client={queryClient}>
      <FormularioPoliza poliza={poliza} alGuardar={vi.fn()} />
    </QueryClientProvider>,
  );
}

function paginada<T>(items: T[]) {
  return {
    data: items,
    meta: { page: 1, pageSize: 20, total: items.length, totalPages: 1 },
  };
}

async function elegirCliente() {
  const combobox = screen.getByRole('combobox', { name: 'Cliente' });
  fireEvent.focus(combobox);
  fireEvent.change(combobox, { target: { value: 'ana' } });
  await screen.findByRole('option', { name: /Ana Pérez/ });
  fireEvent.keyDown(combobox, { key: 'ArrowDown' });
  fireEvent.keyDown(combobox, { key: 'Enter' });
}

async function elegirEnSelect(etiqueta: string, opcion: string) {
  const disparador = screen.getByLabelText(etiqueta);
  fireEvent.pointerDown(disparador, { button: 0, ctrlKey: false });
  fireEvent.click(disparador);
  fireEvent.click(await screen.findByRole('option', { name: opcion }));
}

async function llenarPolizaValida() {
  await elegirCliente();
  await elegirEnSelect('Aseguradora', 'Aseguradora del Pacífico C.A.');
  await elegirEnSelect('Ramo', 'Vehículos');
  fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '150.50' } });
  fireEvent.change(screen.getByLabelText('Fecha de inicio'), { target: { value: '2026-02-01' } });
  fireEvent.change(screen.getByLabelText('Fecha de fin'), { target: { value: '2026-08-01' } });
}

beforeEach(() => {
  vi.clearAllMocks();
  aseguradoras.mockResolvedValue(paginada([ASEGURADORA]));
  ramos.mockResolvedValue([RAMO]);
  listarClientes.mockResolvedValue(paginada([CLIENTE]));
  vi.mocked(polizasApi.cuotas).mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  queryClientActual?.clear();
  queryClientActual = null;
});

describe('FormularioPoliza — cobertura y condiciones (HU-51)', () => {
  it('2 001 caracteres de cobertura muestran el error del campo y no se envía', async () => {
    montar();
    await llenarPolizaValida();
    fireEvent.change(screen.getByLabelText('Cobertura'), { target: { value: 'a'.repeat(2001) } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    expect(
      await screen.findByText('La cobertura no puede superar los 2 000 caracteres'),
    ).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText('Cobertura')).toHaveAttribute('aria-invalid', 'true');
    expect(crear).not.toHaveBeenCalled();
  });

  it('cuenta los caracteres con su máximo y limita el campo a 2 000', () => {
    montar();
    const condiciones = screen.getByLabelText('Condiciones');
    expect(condiciones.tagName).toBe('TEXTAREA');
    expect(condiciones).toHaveAttribute('maxLength', '2000');
    fireEvent.change(condiciones, { target: { value: 'b'.repeat(1234) } });
    expect(screen.getByText('1 234 / 2 000')).toBeInTheDocument();
  });

  it('al registrar envía la cobertura y las condiciones', async () => {
    crear.mockResolvedValue(POLIZA);
    montar();
    await llenarPolizaValida();
    fireEvent.change(screen.getByLabelText('Cobertura'), {
      target: { value: 'Daños propios\nRobo total' },
    });
    fireEvent.change(screen.getByLabelText('Condiciones'), { target: { value: 'Deducible 10 %' } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith(
        expect.objectContaining({
          cobertura: 'Daños propios\nRobo total',
          condiciones: 'Deducible 10 %',
        }),
      ),
    );
  });

  it('al editar, vaciar la cobertura la borra', async () => {
    actualizar.mockResolvedValue(POLIZA);
    montar({ ...POLIZA, cobertura: 'Robo total', condiciones: 'Deducible' });
    expect(screen.getByLabelText('Cobertura')).toHaveValue('Robo total');

    fireEvent.change(screen.getByLabelText('Cobertura'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(
        POLIZA.id,
        expect.objectContaining({ cobertura: null, condiciones: 'Deducible' }),
      ),
    );
  });
});

describe('FormularioPoliza — bien asegurado, beneficiarios y deducible (HU-69)', () => {
  it('envía bien asegurado, beneficiarios y deducible al registrar y aplica sus límites', async () => {
    crear.mockResolvedValue(POLIZA);
    montar();
    await llenarPolizaValida();

    const bien = screen.getByLabelText('Bien o persona asegurada');
    const beneficiarios = screen.getByLabelText('Beneficiarios');
    const deducible = screen.getByLabelText('Deducible');
    expect(bien).toHaveAttribute('maxLength', '300');
    expect(beneficiarios).toHaveAttribute('maxLength', '300');
    expect(deducible).toHaveAttribute('maxLength', '150');

    fireEvent.change(bien, { target: { value: 'Vehículo placa PBA-1234' } });
    fireEvent.change(beneficiarios, { target: { value: 'María Pérez (100 %)' } });
    fireEvent.change(deducible, { target: { value: '10 % mínimo $200' } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith(
        expect.objectContaining({
          bienAsegurado: 'Vehículo placa PBA-1234',
          beneficiarios: 'María Pérez (100 %)',
          deducible: '10 % mínimo $200',
        }),
      ),
    );
  });

  it('al editar precarga los campos y permite limpiarlos a null', async () => {
    actualizar.mockResolvedValue(POLIZA);
    montar({
      ...POLIZA,
      bienAsegurado: 'Casa en Cumbayá',
      beneficiarios: 'Ana Pérez',
      deducible: '$300',
    });

    expect(screen.getByLabelText('Bien o persona asegurada')).toHaveValue('Casa en Cumbayá');
    expect(screen.getByLabelText('Beneficiarios')).toHaveValue('Ana Pérez');
    expect(screen.getByLabelText('Deducible')).toHaveValue('$300');

    fireEvent.change(screen.getByLabelText('Deducible'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(
        POLIZA.id,
        expect.objectContaining({
          bienAsegurado: 'Casa en Cumbayá',
          beneficiarios: 'Ana Pérez',
          deducible: null,
        }),
      ),
    );
  });
});

describe('FormularioPoliza', () => {
  it('valida prima y fechas con el esquema compartido', async () => {
    montar();

    fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Fecha de inicio'), {
      target: { value: '2026-02-01' },
    });
    fireEvent.change(screen.getByLabelText('Fecha de fin'), { target: { value: '2026-02-01' } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    expect(await screen.findByText('La prima debe ser mayor que cero')).toBeInTheDocument();
    expect(
      screen.getByText('La fecha de fin debe ser posterior a la de inicio'),
    ).toBeInTheDocument();
    expect(screen.getByText('Seleccione un cliente')).toBeInTheDocument();
    expect(screen.getByText('Seleccione una aseguradora', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Seleccione un ramo', { selector: 'p' })).toBeInTheDocument();
    expect(crear).not.toHaveBeenCalled();
  });

  it('al crear no pide número y explica que se asigna automáticamente (HU-65)', () => {
    montar();

    expect(screen.queryByLabelText('Número')).not.toBeInTheDocument();
    expect(screen.getByText(/POL-AAAA-NNNNN/)).toBeInTheDocument();
    expect(screen.getByText('Solo los ramos activos del catálogo.')).toBeInTheDocument();
  });

  it('al editar muestra el número en solo lectura y no lo envía en actualizar (HU-65)', async () => {
    actualizar.mockResolvedValue(POLIZA);
    montar(POLIZA);

    const campoNumero = screen.getByLabelText('Número');
    expect(campoNumero).toHaveValue('POL-0001');
    expect(campoNumero).toHaveAttribute('readonly');

    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));
    await waitFor(() => expect(actualizar).toHaveBeenCalled());
    expect(actualizar).toHaveBeenCalledWith(
      POLIZA.id,
      expect.not.objectContaining({ numero: expect.anything() }),
    );
  });

  it('en edición no muestra el cliente y bloquea la prima con pagos validados', () => {
    montar({ ...POLIZA, tienePagosValidados: true });

    expect(screen.queryByLabelText('Cliente')).not.toBeInTheDocument();
    const prima = screen.getByLabelText('Prima total');
    expect(prima).toBeDisabled();
    expect(prima).toHaveAttribute('aria-describedby', expect.stringContaining('prima-ayuda'));
    expect(
      screen.getByText('No se puede modificar: la póliza tiene pagos validados'),
    ).toBeInTheDocument();
  });

  it('en edición envía solo los campos editables contra actualizar', async () => {
    actualizar.mockResolvedValue(POLIZA);
    montar(POLIZA);

    fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '1600.00' } });
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(
        POLIZA.id,
        expect.objectContaining({ primaTotal: '1600.00' }),
      ),
    );
    expect(actualizar).toHaveBeenCalledWith(
      POLIZA.id,
      expect.not.objectContaining({ clienteId: expect.anything() }),
    );
  });

  it('al cambiar la prima con un plan de 3 cuotas avisa que se recalculará (D13)', async () => {
    vi.mocked(polizasApi.cuotas).mockResolvedValue(
      [1, 2, 3].map((numero) => ({
        id: `c${numero}`,
        numero,
        valor: '500.17',
        valorPagado: '0.00',
        fechaVencimiento: `2026-0${numero}-01`,
        estado: 'PENDIENTE' as const,
        aplicaciones: [],
      })),
    );
    montar(POLIZA);

    expect(screen.queryByText(/se recalcularán/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '1600.00' } });

    expect(await screen.findByText(/se recalcularán las 3 cuotas/)).toBeInTheDocument();
  });

  it('con una sola cuota no muestra el aviso de recálculo', async () => {
    vi.mocked(polizasApi.cuotas).mockResolvedValue([
      {
        id: 'c1',
        numero: 1,
        valor: '1500.50',
        valorPagado: '0.00',
        fechaVencimiento: '2026-01-01',
        estado: 'PENDIENTE',
        aplicaciones: [],
      },
    ]);
    montar(POLIZA);
    fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '1600.00' } });

    await waitFor(() => expect(polizasApi.cuotas).toHaveBeenCalled());
    expect(screen.queryByText(/se recalcularán/)).not.toBeInTheDocument();
  });

  it('muestra el 422 de cliente inactivo en su campo', async () => {
    crear.mockRejectedValue(
      new ApiError(
        {
          statusCode: 422,
          code: 'REGLA_NEGOCIO',
          message: 'El cliente está inactivo y no admite nuevas pólizas',
          details: { campo: 'clienteId', motivo: 'CLIENTE_INACTIVO' },
        },
        422,
      ),
    );
    montar();

    await llenarPolizaValida();
    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    expect(
      await screen.findByText('El cliente está inactivo y no admite nuevas pólizas'),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Cliente' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByRole('combobox', { name: 'Cliente' })).toHaveAttribute(
      'aria-describedby',
      expect.stringContaining('poliza-cliente-error'),
    );
  });

  it('un error de un campo que no está montado en edición cae al toast', async () => {
    actualizar.mockRejectedValue(
      new ApiError(
        {
          statusCode: 422,
          code: 'REGLA_NEGOCIO',
          message: 'El cliente está inactivo y no admite nuevas pólizas',
          details: { campo: 'clienteId', motivo: 'CLIENTE_INACTIVO' },
        },
        422,
      ),
    );
    montar(POLIZA);

    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'El cliente está inactivo y no admite nuevas pólizas',
      ),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('un error sin campo identificado cae al toast', async () => {
    actualizar.mockRejectedValue(
      new ApiError(
        { statusCode: 500, code: 'ERROR_INTERNO', message: 'No fue posible guardar' },
        500,
      ),
    );
    montar(POLIZA);

    fireEvent.click(screen.getByTestId('boton-guardar-poliza'));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('No fue posible guardar'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('FormularioPoliza — vista previa del plan', () => {
  it('resume el plan en una frase con el número de cuotas y el primer vencimiento', async () => {
    const poliza = { ...POLIZA, primaTotal: '1200.00' };
    vi.mocked(polizasApi.cuotas).mockResolvedValue(
      Array.from({ length: 12 }, (_, i) => ({
        id: `c${i + 1}`,
        numero: i + 1,
        valor: '100.00',
        valorPagado: '0.00',
        fechaVencimiento: i === 0 ? '2026-10-06' : `2027-${String(i + 1).padStart(2, '0')}-06`,
        estado: 'PENDIENTE' as const,
        aplicaciones: [],
      })),
    );
    montar(poliza);

    expect(
      await screen.findByText('12 cuotas de $100,00. La primera vence el 06/10/2026.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('boton-guardar-poliza')).toBeEnabled();
  });

  it('si el plan guardado no suma la prima, bloquea el guardado con el mensaje de RN-15', async () => {
    vi.mocked(polizasApi.cuotas).mockResolvedValue(
      [1, 2].map((numero) => ({
        id: `c${numero}`,
        numero,
        valor: '30.00',
        valorPagado: '0.00',
        fechaVencimiento: `2026-0${numero}-01`,
        estado: 'PENDIENTE' as const,
        aplicaciones: [],
      })),
    );
    montar(POLIZA);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Las cuotas suman $60,00 y la prima es $1.500,50 (RN-15)',
    );
    expect(screen.getByTestId('boton-guardar-poliza')).toBeDisabled();
    expect(actualizar).not.toHaveBeenCalled();
  });

  it('al crear muestra la cuota única con la prima y el inicio, y la duración de la vigencia', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '1200' } });
    fireEvent.change(screen.getByLabelText('Fecha de inicio'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText('Fecha de fin'), { target: { value: '2027-02-01' } });

    const plan = await screen.findByRole('list', { name: 'Plan de cuotas previsto' });
    const cuotas = within(plan).getAllByRole('listitem');
    expect(cuotas).toHaveLength(1);
    expect(cuotas[0]).toHaveTextContent('$1.200,00');
    expect(cuotas[0]).toHaveTextContent('01/02/2026');
    expect(screen.getByText('Vigencia de 12 meses, hasta el 01/02/2027.')).toBeInTheDocument();
  });

  it('en edición recalcula las cuotas con la prima nueva y conserva sus fechas (D13)', async () => {
    vi.mocked(polizasApi.cuotas).mockResolvedValue(
      [1, 2].map((numero) => ({
        id: `c${numero}`,
        numero,
        valor: '750.25',
        valorPagado: '0.00',
        fechaVencimiento: `2026-0${numero + 2}-15`,
        estado: 'PENDIENTE' as const,
        aplicaciones: [],
      })),
    );
    montar(POLIZA);
    fireEvent.change(screen.getByLabelText('Prima total'), { target: { value: '1000' } });

    const plan = await screen.findByRole('list', { name: 'Plan de cuotas previsto' });
    await waitFor(() => expect(within(plan).getAllByRole('listitem')).toHaveLength(2));
    const [primera, segunda] = within(plan).getAllByRole('listitem');
    expect(primera).toHaveTextContent('$500,00');
    expect(primera).toHaveTextContent('15/03/2026');
    expect(segunda).toHaveTextContent('15/04/2026');
  });

  it('sin prima válida no hay vista previa', () => {
    montar();

    expect(screen.queryByRole('list', { name: 'Plan de cuotas previsto' })).not.toBeInTheDocument();
  });
});
