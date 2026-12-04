import type { IndicadoresCliente, PagoCliente, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dashboardApi } from '../api';
import { PanelCliente } from './PanelCliente';

vi.mock('../api', () => ({ dashboardApi: { misIndicadores: vi.fn(), misPagos: vi.fn() } }));

const MOTIVO = 'La referencia no corresponde';
const POLIZA_ID = '55555555-5555-4555-8555-555555555555';

function paginada<T>(items: T[]): RespuestaPaginada<T> {
  return { data: items, meta: { page: 1, pageSize: 20, total: items.length, totalPages: 1 } };
}

const MESES = Array.from({ length: 12 }, (_, i) => ({
  mes: `2026-${String(i + 1).padStart(2, '0')}`,
  monto: i === 10 ? '150.00' : '0.00',
  pagos: i === 10 ? 1 : 0,
}));

function indicadores(
  poliza: Partial<IndicadoresCliente['polizas'][number]> = {},
): IndicadoresCliente {
  return {
    polizas: [
      {
        id: POLIZA_ID,
        numero: 'POL-0001',
        ramo: 'Vida',
        ramoCodigo: 'VIDA',
        aseguradora: 'Aseguradora del Pacífico C.A.',
        estado: 'VIGENTE',
        enMora: false,
        fechaInicio: '2026-01-01',
        fechaFin: '2027-01-01',
        primaTotal: '300.00',
        pagado: '150.00',
        cuotas: [
          {
            numero: 1,
            fechaVencimiento: '2026-06-01',
            valor: '150.00',
            pendiente: '0.00',
            estado: 'PAGADA',
          },
          {
            numero: 2,
            fechaVencimiento: '2026-12-15',
            valor: '150.00',
            pendiente: '150.00',
            estado: 'PENDIENTE',
          },
        ],
        ...poliza,
      },
    ],
    pagosPorMes: MESES,
  };
}

const RECHAZADO: PagoCliente = {
  id: '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e',
  polizaId: POLIZA_ID,
  numeroPoliza: 'POL-0001',
  monto: '120.50',
  fechaPago: '2026-10-20',
  metodo: 'DEBITO_BANCARIO',
  referencia: 'DB-0009',
  estado: 'RECHAZADO',
  motivoRechazo: MOTIVO,
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: '2026-10-21T10:00:00.000Z',
  recibo: null,
};

const RECIBO = { id: '9b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', codigo: 'RC-0123456789AB' };

function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <PanelCliente />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(dashboardApi.misIndicadores).mockResolvedValue(indicadores());
  vi.mocked(dashboardApi.misPagos).mockResolvedValue(
    paginada([
      RECHAZADO,
      { ...RECHAZADO, id: 'otro', estado: 'VALIDADO', motivoRechazo: null, recibo: RECIBO },
    ]),
  );
});

afterEach(cleanup);

describe('PanelCliente (HU-19)', () => {
  it('el pago validado guarda las acciones de su recibo en el despliegue de su fila (HU-25)', async () => {
    montar();
    const fila = await screen.findByRole('button', { name: /POL-0001.*Validado/ });
    expect(fila).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(fila);
    expect(fila).toHaveAttribute('aria-expanded', 'true');
    const detalle = document.getElementById(fila.getAttribute('aria-controls') ?? '');
    expect(detalle).not.toBeNull();
    const imprimir = within(detalle as HTMLElement).getByRole('link', {
      name: 'Imprimir recibo RC-0123456789AB',
    });
    expect(imprimir).toHaveAttribute('href', `/portal/recibos/${RECIBO.id}`);
    expect(
      within(detalle as HTMLElement).getByRole('link', {
        name: 'Verificar recibo RC-0123456789AB',
      }),
    ).toHaveAttribute('href', '/recibos/verificar/RC-0123456789AB');
    expect(screen.getAllByRole('link', { name: /Imprimir recibo/ })).toHaveLength(1);
  });

  it('el historial agrupa los pagos por mes y cada fila dice su estado en texto', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Octubre 2026' })).toBeInTheDocument();
    const fila = screen.getByRole('button', { name: /POL-0001.*Rechazado/ });
    expect(fila.querySelector('[data-estado="RECHAZADO"]')).toHaveTextContent('Rechazado');
  });

  it('el héroe dibuja el avance de la póliza urgente en su anillo', async () => {
    montar();
    const heroe = await screen.findByTestId('heroe-portal');
    const anillo = within(heroe).getByTestId('anillo-avance');
    expect(anillo).toHaveAttribute('data-avance', '50');
    expect(anillo).toHaveTextContent('50 %');
    expect(anillo).toHaveTextContent('pagado');
  });

  it('el resumen muestra lo pagado en el año, las pólizas vigentes y el próximo vencimiento', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T15:00:00Z'));
    montar();
    const resumen = await screen.findByRole('list', { name: 'Resumen de su cuenta' });
    const [pagado, vigentes, proximo] = within(resumen).getAllByRole('listitem');
    expect(pagado).toHaveTextContent('Pagado en 2026');
    expect(pagado).toHaveTextContent('$150,00');
    expect(pagado).toHaveTextContent('1 pago validado');
    expect(vigentes).toHaveTextContent('Pólizas vigentes');
    expect(vigentes).toHaveTextContent('1');
    expect(vigentes).toHaveTextContent('Prima $300,00');
    expect(proximo).toHaveTextContent('Próximo vencimiento');
    expect(proximo).toHaveTextContent('15/12/2026');
    expect(proximo).toHaveTextContent('$150,00');
    vi.useRealTimers();
  });

  it('el cliente ve el motivo bajo su pago rechazado, y solo ahí', async () => {
    montar();
    const motivo = await screen.findByText(MOTIVO);
    const fila = motivo.closest('ol')?.closest('li') ?? null;
    expect(fila).not.toBeNull();
    expect((fila as HTMLElement).querySelector('[data-estado="RECHAZADO"]')).not.toBeNull();
    expect(screen.getAllByText(/Motivo del rechazo/)).toHaveLength(1);
  });

  it('una póliza en mora lo dice y lo explica, y el héroe muestra lo vencido', async () => {
    vi.mocked(dashboardApi.misIndicadores).mockResolvedValue(
      indicadores({
        enMora: true,
        cuotas: [
          {
            numero: 1,
            fechaVencimiento: '2026-10-01',
            valor: '150.00',
            pendiente: '150.00',
            estado: 'VENCIDA',
          },
        ],
      }),
    );
    montar();

    expect(await screen.findByText('En mora')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Tiene una cuota vencida. Comuníquese con Oasis Seguros para ponerse al día.',
      ),
    ).toBeInTheDocument();
    const heroe = screen.getByTestId('heroe-portal');
    expect(heroe).toHaveAttribute('data-urgente', 'VENCIDA');
    expect(
      within(heroe).getByText('Comuníquese con Oasis Seguros para ponerse al día.'),
    ).toBeInTheDocument();
  });

  it('el pago por validar manda en el héroe cuando no hay mora', async () => {
    vi.mocked(dashboardApi.misPagos).mockResolvedValue(
      paginada([{ ...RECHAZADO, id: 'nuevo', estado: 'REGISTRADO', motivoRechazo: null }]),
    );
    montar();
    await screen.findByTestId('heroe-portal');
    expect(screen.getByTestId('heroe-portal')).toHaveAttribute('data-urgente', 'EN_VALIDACION');
    expect(screen.getByRole('heading', { name: 'En curso' })).toBeInTheDocument();
  });

  it('sin mora ni pagos en curso, el héroe anuncia la próxima cuota', async () => {
    montar();
    const heroe = await screen.findByTestId('heroe-portal');
    expect(heroe).toHaveAttribute('data-urgente', 'PROXIMA');
    expect(heroe).toHaveTextContent('Su próxima cuota vence el 15/12/2026.');
  });

  it('la tarjeta de la póliza muestra el avance y despliega sus cuotas al tocarla', async () => {
    montar();
    const boton = await screen.findByRole('button', { name: /Vida/ });
    expect(screen.getByTestId('avance-poliza')).toHaveAttribute('data-avance', '50');
    expect(boton).toHaveTextContent('Pagado $150,00 de $300,00');
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    const cuotas = screen.getByRole('list', { name: 'Cuotas de la póliza POL-0001' });
    expect(within(cuotas).getAllByRole('listitem')).toHaveLength(2);
  });

  it('el historial muestra cinco pagos y «Ver todos» despliega el resto', async () => {
    const pagos = Array.from({ length: 7 }, (_, i) => ({
      ...RECHAZADO,
      id: `pago-${i}`,
      estado: 'VALIDADO' as const,
      motivoRechazo: null,
      fechaPago: `2026-10-${String(20 - i).padStart(2, '0')}`,
    }));
    vi.mocked(dashboardApi.misPagos).mockResolvedValue(paginada(pagos));
    montar();
    const ver = await screen.findByRole('button', { name: 'Ver todos los pagos (7)' });
    expect(ver).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(ver);
    expect(ver).toHaveAttribute('aria-expanded', 'true');
    expect(ver).toHaveTextContent('Ver menos pagos');
  });

  it('explica el motivo de los vacíos', async () => {
    vi.mocked(dashboardApi.misPagos).mockResolvedValue(paginada([]));
    montar();
    expect(await screen.findByText('Aún no tiene pagos registrados.')).toBeInTheDocument();
  });

  it('un error de carga ofrece reintentar', async () => {
    vi.mocked(dashboardApi.misIndicadores).mockRejectedValue(new Error('Sin conexión'));
    montar();
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reintentar/ })).toBeInTheDocument();
  });

  it('el inicio muestra tres pólizas, la de mora primero, y enlaza a todas', async () => {
    const base = indicadores().polizas[0];
    const polizas = Array.from({ length: 5 }, (_, i) => ({
      ...base,
      id: `poliza-${i}`,
      numero: `POL-000${i}`,
      enMora: i === 4,
    }));
    vi.mocked(dashboardApi.misIndicadores).mockResolvedValue({ ...indicadores(), polizas });
    montar();

    const lista = await screen.findByRole('list', { name: 'Pólizas destacadas' });
    const tarjetas = within(lista).getAllByRole('button', { name: /Vida/ });
    expect(tarjetas).toHaveLength(3);
    expect(tarjetas[0]).toHaveTextContent('POL-0004');
    expect(screen.getByRole('link', { name: 'Ver todas mis pólizas (5)' })).toHaveAttribute(
      'href',
      '/portal/polizas',
    );
  });

  it('con tres pólizas o menos no ofrece el enlace a todas', async () => {
    montar();
    await screen.findByRole('list', { name: 'Pólizas destacadas' });
    expect(screen.queryByRole('link', { name: /Ver todas mis pólizas/ })).not.toBeInTheDocument();
  });
});
