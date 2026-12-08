import type { Cuota, Poliza } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { polizasApi } from '../api';
import { PlanCuotasDialog } from './PlanCuotasDialog';

vi.mock('../api', () => ({
  polizasApi: { cuotas: vi.fn(), definirCuotas: vi.fn(), reprogramarCuotas: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const cuotas = vi.mocked(polizasApi.cuotas);
const definirCuotas = vi.mocked(polizasApi.definirCuotas);
const reprogramarCuotas = vi.mocked(polizasApi.reprogramarCuotas);

const POLIZA = {
  id: '55555555-5555-4555-8555-555555555555',
  numero: 'POL-0001',
  primaTotal: '100.00',
  fechaInicio: '2026-01-31',
  fechaFin: '2026-12-31',
  estado: 'VIGENTE',
  tienePagosValidados: false,
  enMora: false,
} as Poliza;

const CUOTA_UNICA: Cuota = {
  id: 'c1',
  numero: 1,
  valor: '100.00',
  valorPagado: '0.00',
  fechaVencimiento: '2026-01-31',
  estado: 'PENDIENTE',
  aplicaciones: [],
};

function montar(poliza: Poliza = POLIZA) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PlanCuotasDialog poliza={poliza} abierto alCambiarAbierto={vi.fn()} />
    </QueryClientProvider>,
  );
}

async function proponer(n: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Cambiar plan' }));
  fireEvent.change(screen.getByLabelText('Número de cuotas'), { target: { value: n } });
  fireEvent.click(screen.getByRole('button', { name: 'Proponer' }));
}

const valores = () =>
  screen.getAllByLabelText(/^Valor de la cuota/).map((e) => (e as HTMLInputElement).value);

beforeEach(() => {
  vi.clearAllMocks();
  cuotas.mockResolvedValue([CUOTA_UNICA]);
});

afterEach(cleanup);

describe('PlanCuotasDialog (HU-35)', () => {
  it('muestra el plan actual con número, valor, vencimiento y estado', async () => {
    montar();

    const fila = (await screen.findByText('31/01/2026')).closest('tr') as HTMLElement;
    expect(within(fila).getByText('$100,00')).toBeInTheDocument();
    expect(within(fila).getByText('Pendiente')).toBeInTheDocument();
  });

  it('propone 3 cuotas de 100 como 33,33 / 33,33 / 33,34 con fechas mensuales y dice «Cuadra»', async () => {
    montar();
    await proponer('3');

    expect(valores()).toEqual(['33.33', '33.33', '33.34']);
    expect(
      screen
        .getAllByLabelText(/^Vencimiento de la cuota/)
        .map((e) => (e as HTMLInputElement).value),
    ).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(screen.getByRole('status')).toHaveTextContent('Cuadra');
    expect(screen.getByRole('button', { name: 'Guardar plan' })).toBeEnabled();
  });

  it('si una cuota baja a 30 dice «Faltan $3,33» y no deja guardar', async () => {
    montar();
    await proponer('3');

    fireEvent.change(screen.getByLabelText('Valor de la cuota 1'), { target: { value: '30' } });

    expect(screen.getByRole('status')).toHaveTextContent('Faltan $3,33');
    expect(screen.getByRole('button', { name: 'Guardar plan' })).toBeDisabled();
  });

  it('guarda el plan propuesto', async () => {
    definirCuotas.mockResolvedValue([CUOTA_UNICA]);
    montar();
    await proponer('2');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar plan' }));

    await waitFor(() =>
      expect(definirCuotas).toHaveBeenCalledWith(POLIZA.id, {
        cuotas: [
          { numero: 1, valor: '50.00', fechaVencimiento: '2026-01-31' },
          { numero: 2, valor: '50.00', fechaVencimiento: '2026-02-28' },
        ],
      }),
    );
  });

  it('muestra el error 422 del API en el diálogo', async () => {
    definirCuotas.mockRejectedValue(
      new ApiError(
        {
          message: 'El plan no se puede cambiar: la póliza ya tiene pagos validados',
          code: 'REGLA_NEGOCIO',
          details: { motivo: 'PLAN_CON_PAGOS_VALIDADOS' },
        },
        422,
      ),
    );
    montar();
    await proponer('2');

    fireEvent.click(screen.getByRole('button', { name: 'Guardar plan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/ya tiene pagos validados/);
  });

  it('una póliza no vigente es de solo lectura y explica por qué', async () => {
    montar({ ...POLIZA, estado: 'CANCELADA' });

    expect(await screen.findByText('31/01/2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cambiar plan' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reprogramar cuotas pendientes' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/no está vigente/)).toBeInTheDocument();
  });

  it('con pagos validados y todas las cuotas pagadas es de solo lectura', async () => {
    cuotas.mockResolvedValue([{ ...CUOTA_UNICA, valorPagado: '100.00', estado: 'PAGADA' }]);
    montar({ ...POLIZA, tienePagosValidados: true });

    expect(await screen.findByText('31/01/2026')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reprogramar cuotas pendientes' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Todas las cuotas ya están pagadas/)).toBeInTheDocument();
  });
});

describe('PlanCuotasDialog — reprogramar cuotas pendientes (HU-78)', () => {
  const CUOTAS_CON_PAGO: Cuota[] = [
    {
      id: 'c1',
      numero: 1,
      valor: '40.00',
      valorPagado: '40.00',
      fechaVencimiento: '2026-01-31',
      estado: 'PAGADA',
      aplicaciones: [],
    },
    {
      id: 'c2',
      numero: 2,
      valor: '30.00',
      valorPagado: '15.00',
      fechaVencimiento: '2026-03-31',
      estado: 'PARCIAL',
      aplicaciones: [],
    },
    {
      id: 'c3',
      numero: 3,
      valor: '30.00',
      valorPagado: '0.00',
      fechaVencimiento: '2026-05-31',
      estado: 'PENDIENTE',
      aplicaciones: [],
    },
  ];

  it('conserva cuotas pagadas en solo lectura, exige valor >= valorPagado y suma = primaTotal, y llama a reprogramarCuotas', async () => {
    cuotas.mockResolvedValue(CUOTAS_CON_PAGO);
    reprogramarCuotas.mockResolvedValue(CUOTAS_CON_PAGO);
    montar({ ...POLIZA, tienePagosValidados: true });

    fireEvent.click(await screen.findByRole('button', { name: 'Reprogramar cuotas pendientes' }));

    // La cuota 1 (PAGADA) es solo lectura: no tiene input editable.
    expect(screen.queryByLabelText('Valor de la cuota 1')).not.toBeInTheDocument();
    expect(screen.getByText('Cuota 1')).toBeInTheDocument();

    // Si la cuota 2 parcial baja por debajo de lo pagado ($15,00), bloquea el guardado.
    fireEvent.change(screen.getByLabelText('Valor de la cuota 2'), { target: { value: '10.00' } });
    fireEvent.change(screen.getByLabelText('Valor de la cuota 3'), { target: { value: '50.00' } });
    expect(await screen.findByText(/no puede ser menor a lo ya pagado/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar reprogramación' })).toBeDisabled();

    // Al ajustar a valores válidos que suman la prima ($40 + $25 + $35 = $100), permite guardar.
    fireEvent.change(screen.getByLabelText('Valor de la cuota 2'), { target: { value: '25.00' } });
    fireEvent.change(screen.getByLabelText('Valor de la cuota 3'), { target: { value: '35.00' } });
    fireEvent.change(screen.getByLabelText('Vencimiento de la cuota 3'), {
      target: { value: '2026-06-30' },
    });

    expect(screen.getByRole('status')).toHaveTextContent('Cuadra');
    const guardar = screen.getByRole('button', { name: 'Guardar reprogramación' });
    expect(guardar).toBeEnabled();
    fireEvent.click(guardar);

    await waitFor(() =>
      expect(reprogramarCuotas).toHaveBeenCalledWith(POLIZA.id, {
        cuotas: [
          { numero: 2, valor: '25.00', fechaVencimiento: '2026-03-31' },
          { numero: 3, valor: '35.00', fechaVencimiento: '2026-06-30' },
        ],
      }),
    );
  });
});

describe('PlanCuotasDialog — línea de tiempo', () => {
  it('resume lo pagado del plan y propone las cuotas como pasos escalonados', async () => {
    cuotas.mockResolvedValue([{ ...CUOTA_UNICA, valorPagado: '40.00', estado: 'PARCIAL' }]);
    montar();

    expect(await screen.findByText('Pagado $40,00 de $100,00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar plan' }));
    fireEvent.change(screen.getByLabelText('Número de cuotas'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Proponer' }));

    const lista = screen.getByRole('list', { name: 'Cuotas propuestas' });
    const pasos = within(lista).getAllByRole('listitem');
    expect(pasos).toHaveLength(3);
    expect(pasos[2]).toHaveClass('escalonado');
    expect(pasos[2].style.getPropertyValue('--i')).toBe('2');
  });
});
