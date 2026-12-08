import type { IndicadoresPersonal, Pago, UsuarioSesion } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/lib/auth-store';

import { dashboardApi } from '../api';
import { PanelPersonal } from './PanelPersonal';

vi.mock('../api', () => ({
  dashboardApi: { indicadores: vi.fn(), saldoOperadora: vi.fn(), pagosRecientes: vi.fn() },
}));

const MESES = [
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
];

export function indicadores(cambios: Partial<IndicadoresPersonal> = {}): IndicadoresPersonal {
  return {
    generadoEn: '2026-11-30T15:00:00.000-05:00',
    porValidar: {
      total: 5,
      monto: '778.40',
      antiguos: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          numeroPoliza: 'POL-001',
          cliente: 'Ana Paredes',
          monto: '120.00',
          fechaPago: '2026-11-25',
          diasEspera: 5,
        },
      ],
    },
    cobranza: {
      meses: MESES.map((mes, i) => ({ mes, monto: `${(i + 1) * 100}.00`, pagos: i + 1 })),
      mesActual: '1200.00',
      mesAnterior: '1000.00',
      esperadoMes: '1000.00',
      cubiertoMes: '700.00',
    },
    cartera: {
      alDia: '5000.00',
      porVencer: '300.00',
      vencida: '120.00',
      cuotasPorVencer: 2,
      cuotasVencidas: 1,
    },
    polizas: { vigentes: 26, enMora: 3, primaVigente: '48200.00', clientesActivos: 20 },
    polizasPorVencer30Dias: 4,
    recibos: { anclados: 10, enProceso: 2, fallidos: 1 },
    porAseguradora: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        nombre: 'Seguros Sucre',
        polizas: 4,
        primaVigente: '9000.00',
        pendiente: '3000.00',
      },
    ],
    porRamo: [
      {
        id: '33333333-3333-4333-8333-333333333333',
        codigo: 'VIDA',
        nombre: 'Vida',
        polizas: 4,
        primaVigente: '9000.00',
        pendiente: '3000.00',
      },
    ],
    proximasCuotas: [
      {
        cuotaId: '44444444-4444-4444-8444-444444444444',
        polizaId: '55555555-5555-4555-8555-555555555555',
        numeroPoliza: 'POL-002',
        cliente: 'Luis Mora',
        numero: 2,
        fechaVencimiento: '2026-12-05',
        pendiente: '90.00',
        diasRestantes: 5,
      },
    ],
    ...cambios,
  };
}

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

function pago(cambios: Partial<Pago>): Pago {
  return {
    id: '66666666-6666-4666-8666-666666666666',
    polizaId: '77777777-7777-4777-8777-777777777777',
    numeroPoliza: 'POL-010',
    monto: '45.00',
    fechaPago: '2026-11-30',
    metodo: 'TRANSFERENCIA',
    estado: 'REGISTRADO',
    createdAt: hace(2),
    updatedAt: hace(2),
    ...cambios,
  };
}

function paginaDe(pagos: Pago[]) {
  return { data: pagos, meta: { page: 1, pageSize: 6, total: pagos.length, totalPages: 1 } };
}

function montar(ruta = '/') {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[ruta]}>
        <PanelPersonal />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const usuario = (rol: UsuarioSesion['rol']) =>
  ({ id: 'u1', email: 'x@oasis.com', nombre: 'X', rol }) as UsuarioSesion;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(dashboardApi.indicadores).mockResolvedValue(indicadores());
  vi.mocked(dashboardApi.saldoOperadora).mockResolvedValue({ disponible: false });
  vi.mocked(dashboardApi.pagosRecientes).mockImplementation((estado) =>
    Promise.resolve(
      paginaDe(
        estado === 'VALIDADO'
          ? [pago({ id: 'v', numeroPoliza: 'POL-011', estado: 'VALIDADO', validadoEn: hace(0.5) })]
          : [pago({})],
      ),
    ),
  );
  useAuthStore.setState({ accessToken: 't', usuario: usuario('OPERADOR'), autenticado: true });
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('PanelPersonal', () => {
  it('«Validar pagos» abre Pagos ya filtrado por REGISTRADO y la cifra es el total', async () => {
    montar();

    expect(await screen.findByRole('link', { name: 'Validar pagos' })).toHaveAttribute(
      'href',
      '/pagos?estado=REGISTRADO',
    );
    await waitFor(() => expect(screen.getByTestId('cifra-por-validar')).toHaveTextContent(/^5$/));
    expect(screen.getByText(/\$778,40/)).toBeInTheDocument();
    expect(screen.getByText('Espera 5 días')).toBeInTheDocument();
  });

  it('sin pagos por validar muestra «Todo validado»', async () => {
    vi.mocked(dashboardApi.indicadores).mockResolvedValue(
      indicadores({ porValidar: { total: 0, monto: '0.00', antiguos: [] } }),
    );
    montar();

    expect(await screen.findByText('Todo validado')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('cifra-por-validar')).toHaveTextContent(/^0$/));
  });

  it('la cobranza compara con el mes anterior con texto y muestra el avance', async () => {
    montar();

    expect(await screen.findByRole('heading', { name: 'Cobranza de noviembre' })).toBeVisible();
    expect(screen.getByText('20 % más que octubre')).toBeInTheDocument();
    // Promedio de 100…1200: 650,00.
    expect(screen.getByText(/Promedio de 12 meses/)).toHaveTextContent('$650,00');
    expect(screen.getByRole('progressbar', { name: /Avance/ })).toHaveAttribute(
      'aria-valuenow',
      '70',
    );
    expect(screen.getByText(/Cubierto el/)).toHaveTextContent('Cubierto el 70 % de lo que vence');
  });

  it('el gráfico ofrece los doce meses en una tabla y la etiqueta por teclado', async () => {
    montar();

    const tabla = await screen.findByRole('table', { name: 'Pagos validados por mes' });
    expect(within(tabla).getAllByRole('row')).toHaveLength(13);

    const barras = screen.getAllByRole('img', { name: /pagos?$/ });
    expect(barras).toHaveLength(12);
    barras[11].focus();
    fireEvent.keyDown(barras[11], { key: 'ArrowLeft' });
    expect(barras[10]).toHaveFocus();
  });

  it('las cifras y los tramos de cartera enlazan a su lista filtrada', async () => {
    montar();

    expect(await screen.findByRole('link', { name: /En mora/ })).toHaveAttribute(
      'href',
      '/cartera?vista=VENCIDAS',
    );
    expect(screen.getByRole('link', { name: /Por vencer/ })).toHaveAttribute(
      'href',
      '/cartera?vista=POR_VENCER',
    );
    expect(screen.getByRole('link', { name: /Seguros Sucre/ })).toHaveAttribute(
      'href',
      '/cartera?aseguradoraId=22222222-2222-4222-8222-222222222222',
    );
    expect(screen.getByRole('link', { name: /Pólizas por vencer \(30 días\)/ })).toHaveAttribute(
      'href',
      '/polizas?venceEnDias=30',
    );
    expect(screen.getByRole('link', { name: /Pólizas por vencer \(30 días\)/ })).toHaveTextContent(
      '4',
    );
  });

  it('cada cifra lleva su contexto real y la de mora el monto vencido', async () => {
    montar();

    expect(await screen.findByRole('link', { name: /Pólizas vigentes/ })).toHaveTextContent(
      'En 1 ramo',
    );
    expect(screen.getByRole('link', { name: /Prima vigente/ })).toHaveTextContent(
      'Con 1 aseguradora',
    );
    expect(screen.getByRole('link', { name: /En mora/ })).toHaveTextContent('$120,00 vencido');
  });

  it('las etiquetas y los detalles de las cifras se leen completos, sin truncate (360 px)', async () => {
    montar();

    const cifras = [
      ['Pólizas vigentes', 'En 1 ramo'],
      ['Prima vigente', 'Con 1 aseguradora'],
      ['Clientes activos', '1,3 pólizas por cliente'],
      ['En mora', '$120,00 vencido'],
    ] as const;

    for (const [etiqueta, detalle] of cifras) {
      const tarjeta = await screen.findByRole('link', {
        name: new RegExp(`^${etiqueta}`),
      });
      expect(within(tarjeta).getByText(etiqueta)).not.toHaveClass('truncate');
      expect(within(tarjeta).getByText(detalle)).not.toHaveClass('truncate');
    }
  });

  it('las próximas cuotas abren su póliza y «Ver la cartera» lleva a Cartera', async () => {
    montar();

    expect(await screen.findByRole('link', { name: /Luis Mora/ })).toHaveAttribute(
      'href',
      '/polizas/55555555-5555-4555-8555-555555555555',
    );
    expect(screen.getByRole('link', { name: 'Ver la cartera' })).toHaveAttribute(
      'href',
      '/cartera',
    );
  });

  it('la actividad reciente une registros y validaciones del más reciente al más antiguo', async () => {
    montar();

    const actividad = await screen.findByRole('region', { name: 'Actividad reciente' });
    const filas = await within(actividad).findAllByRole('listitem');
    expect(filas).toHaveLength(2);
    expect(filas[0]).toHaveTextContent('POL-011');
    expect(filas[0]).toHaveTextContent('Validado hace 30 min');
    expect(filas[1]).toHaveTextContent('Registrado hace 2 horas');
    expect(within(filas[1]).getByRole('link')).toHaveAttribute(
      'href',
      '/pagos?polizaId=77777777-7777-4777-8777-777777777777',
    );
    expect(dashboardApi.pagosRecientes).toHaveBeenCalledWith('REGISTRADO');
    expect(dashboardApi.pagosRecientes).toHaveBeenCalledWith('VALIDADO');
  });

  it('el OPERADOR no ve el panel de anclaje ni consulta el saldo', async () => {
    montar();

    await screen.findByRole('heading', { name: 'Por validar' });
    expect(screen.queryByRole('heading', { name: 'Salud del anclaje' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Recibos en la cadena' })).not.toBeInTheDocument();
    expect(dashboardApi.saldoOperadora).not.toHaveBeenCalled();
  });

  it('el ADMIN ve el saldo y los recibos que requieren atención', async () => {
    useAuthStore.setState({ usuario: usuario('ADMIN') });
    montar();

    expect(await screen.findByRole('heading', { name: 'Salud del anclaje' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recibos en la cadena' })).toBeInTheDocument();
    expect(screen.getByText('Requieren atención')).toBeInTheDocument();
  });

  it('cada cifra del anclaje abre los recibos ya filtrados por su estado', async () => {
    useAuthStore.setState({ usuario: usuario('ADMIN') });
    montar();

    expect(await screen.findByRole('link', { name: /Verificables/ })).toHaveAttribute(
      'href',
      '/recibos?estado=ANCLADO',
    );
    expect(screen.getByRole('link', { name: /En proceso/ })).toHaveAttribute(
      'href',
      '/recibos?estados=ENVIADO,PENDIENTE_ANCLAJE',
    );
    expect(screen.getByRole('link', { name: /Requieren atención/ })).toHaveAttribute(
      'href',
      '/recibos?estado=FALLIDO',
    );
  });

  it('un error del API ofrece reintentar', async () => {
    vi.mocked(dashboardApi.indicadores).mockRejectedValueOnce(new Error('Sin conexión'));
    montar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Por validar' })).toBeInTheDocument();
  });

  it('pide los indicadores del rango de fechas que trae la URL', async () => {
    montar('/?desde=2026-11-01&hasta=2026-11-30');

    await waitFor(() =>
      expect(dashboardApi.indicadores).toHaveBeenCalledWith({
        desde: '2026-11-01',
        hasta: '2026-11-30',
      }),
    );
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-11-30');
  });

  it('al cambiar las fechas vuelve a pedir el panel y limpia el rango', async () => {
    montar();

    await screen.findByRole('heading', { name: 'Por validar' });
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-10-01' } });

    await waitFor(() =>
      expect(dashboardApi.indicadores).toHaveBeenLastCalledWith(
        expect.objectContaining({ desde: '2026-10-01' }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar periodo' }));
    await waitFor(() => expect(dashboardApi.indicadores).toHaveBeenLastCalledWith(undefined));
  });

  it('las cifras de pólizas abren la lista ya filtrada y la cobranza sus pagos del mes', async () => {
    montar();

    expect(await screen.findByRole('link', { name: /^Pólizas vigentes/ })).toHaveAttribute(
      'href',
      '/polizas?estado=VIGENTE',
    );
    expect(screen.getByRole('link', { name: /^Prima vigente/ })).toHaveAttribute(
      'href',
      '/polizas?estado=VIGENTE',
    );
    expect(screen.getByRole('link', { name: 'Ver los cobros' })).toHaveAttribute(
      'href',
      '/pagos?estado=VALIDADO&desde=2026-11-01&hasta=2026-11-30',
    );
  });

  it('«Ver los cobros» usa el rango elegido, no el último mes', async () => {
    montar('/?desde=2026-09-01&hasta=2026-09-30');

    expect(await screen.findByRole('link', { name: 'Ver los cobros' })).toHaveAttribute(
      'href',
      '/pagos?estado=VALIDADO&desde=2026-09-01&hasta=2026-09-30',
    );
  });

  it('cada ramo abre las pólizas filtradas por ese ramo', async () => {
    montar();

    expect(await screen.findByRole('link', { name: /Vida/ })).toHaveAttribute(
      'href',
      '/polizas?ramoId=33333333-3333-4333-8333-333333333333',
    );
  });
});
