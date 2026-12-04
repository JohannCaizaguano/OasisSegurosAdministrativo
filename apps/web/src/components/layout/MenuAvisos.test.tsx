import type { IndicadoresPersonal } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';

import { MenuAvisos } from './MenuAvisos';

vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { indicadores: vi.fn() } }));

const PAGO = {
  id: '11111111-1111-1111-1111-111111111111',
  numeroPoliza: 'VEH-2026-001',
  cliente: 'María Cabrera',
  monto: '86.40',
  fechaPago: '2026-11-25',
  diasEspera: 5,
};

function avisos({
  porValidar,
  vencidas,
  antiguos = [],
}: {
  porValidar: number;
  vencidas: number;
  antiguos?: (typeof PAGO)[];
}) {
  vi.mocked(dashboardApi.indicadores).mockResolvedValue({
    porValidar: { total: porValidar, monto: '888.15', antiguos },
    cartera: {
      alDia: '0',
      porVencer: '0',
      vencida: '1250.50',
      cuotasPorVencer: 0,
      cuotasVencidas: vencidas,
    },
  } as unknown as IndicadoresPersonal);
}

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <MenuAvisos />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function abrir() {
  const boton = await screen.findByTestId('menu-avisos');
  fireEvent.pointerDown(boton, { button: 0 });
  fireEvent.click(boton);
  return boton;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MenuAvisos', () => {
  it('cuenta lo pendiente en el nombre del botón y en el punto de error', async () => {
    avisos({ porValidar: 3, vencidas: 2 });
    montar();

    expect(await screen.findByRole('button', { name: 'Avisos: 5 pendientes' })).toBeInTheDocument();
    expect(screen.getByTestId('punto-aviso')).toBeInTheDocument();
  });

  it('muestra los pagos que más esperan con cliente, póliza, monto y espera', async () => {
    avisos({ porValidar: 3, vencidas: 0, antiguos: [PAGO] });
    montar();
    await abrir();

    const fila = await screen.findByRole('menuitem', { name: /María Cabrera/ });
    expect(fila).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
    expect(fila).toHaveTextContent('VEH-2026-001');
    expect(fila).toHaveTextContent('$86,40');
    expect(fila).toHaveTextContent('Espera 5 días');
  });

  it('lleva las cuotas vencidas con su monto a la cartera filtrada', async () => {
    avisos({ porValidar: 0, vencidas: 2 });
    montar();
    await abrir();

    const cuotas = await screen.findByRole('menuitem', { name: /Cuotas vencidas, 2/ });
    expect(cuotas).toHaveAttribute('href', '/cartera?vista=VENCIDAS');
    expect(cuotas).toHaveTextContent('$1.250,50');
  });

  it('cierra con «Ver todos los pagos por validar»', async () => {
    avisos({ porValidar: 7, vencidas: 0, antiguos: [PAGO] });
    montar();
    await abrir();

    const pie = await screen.findByRole('menuitem', { name: /Ver todos los pagos por validar/ });
    expect(pie).toHaveAttribute('href', '/pagos?estado=REGISTRADO');
    expect(within(pie).getByText(/7/)).toBeInTheDocument();
  });

  it('con todo en cero no muestra el punto y dice «Todo al día»', async () => {
    avisos({ porValidar: 0, vencidas: 0 });
    montar();
    const boton = await screen.findByTestId('menu-avisos');
    expect(boton).toHaveAttribute('aria-label', 'Avisos');

    await abrir();

    expect(await screen.findByText('Todo al día')).toBeInTheDocument();
    expect(screen.queryByTestId('punto-aviso')).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('se abre con la campana y se cierra con Esc', async () => {
    avisos({ porValidar: 1, vencidas: 0, antiguos: [PAGO] });
    montar();
    await abrir();
    expect(await screen.findByRole('menuitem', { name: /María Cabrera/ })).toBeVisible();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });
});
