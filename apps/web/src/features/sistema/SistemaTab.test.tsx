import type { EstadoSistemaRespuesta } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/lib/auth-store';

import { sistemaApi } from './api';
import { SistemaTab } from './SistemaTab';

vi.mock('./api', () => ({ sistemaApi: { estado: vi.fn(), ejecutarTarea: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const estado = vi.mocked(sistemaApi.estado);
const ejecutarTarea = vi.mocked(sistemaApi.ejecutarTarea);

const ESTADO: EstadoSistemaRespuesta = {
  servicios: [
    { nombre: 'API', estado: 'OK', latenciaMs: 12, detalle: null },
    { nombre: 'Base de datos', estado: 'OK', latenciaMs: 3, detalle: null },
    { nombre: 'Redis', estado: 'DEGRADADO', latenciaMs: 240, detalle: 'Latencia alta' },
    { nombre: 'Worker', estado: 'CAIDO', latenciaMs: null, detalle: 'Sin latidos' },
    // El worker que late no mide latencia de petición: `null` no significa «sin respuesta».
    { nombre: 'Worker (latido)', estado: 'OK', latenciaMs: null, detalle: 'Latido hace 10 s' },
  ],
  tareas: [
    {
      nombre: 'marcar-cuotas-vencidas',
      horario: 'Cada hora',
      ultimaEjecucionEn: '2026-12-02T15:00:00.000Z',
      estado: 'OK',
      ejecutable: true,
      motivoNoEjecutable: null,
      detalle: null,
    },
    {
      nombre: 'saldo-operadora',
      horario: 'Cada 5 minutos',
      ultimaEjecucionEn: null,
      estado: 'SIN_EJECUCION',
      ejecutable: false,
      motivoNoEjecutable: 'La ejecuta el worker al arrancar',
      detalle: 'La última corrida no dejó registro',
    },
  ],
};

function montar(rol: 'ADMIN' | 'OPERADOR' = 'ADMIN') {
  useAuthStore.setState({
    accessToken: 't',
    autenticado: true,
    usuario: { id: 'u1', email: 'a@oasis.com', nombre: 'Ada', rol, clienteId: null },
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SistemaTab />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  estado.mockResolvedValue(ESTADO);
  ejecutarTarea.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('SistemaTab (HU-56)', () => {
  it('muestra el estado de cada servicio con su latencia en texto', async () => {
    montar();

    const servicios = await screen.findByRole('list', { name: 'Estado de los servicios' });
    expect(within(servicios).getByText('API')).toBeInTheDocument();
    expect(within(servicios).getByText('12 ms')).toBeInTheDocument();
    expect(within(servicios).getByText('Degradado')).toBeInTheDocument();
    expect(within(servicios).getByText('Caído')).toBeInTheDocument();
    expect(within(servicios).getByText(/Sin latidos/)).toBeInTheDocument();
  });

  it('lista las tareas con su horario y su última ejecución en hora de Ecuador', async () => {
    montar();

    const tareas = await screen.findByRole('list', { name: 'Tareas programadas' });
    expect(within(tareas).getByText('marcar-cuotas-vencidas')).toBeInTheDocument();
    expect(within(tareas).getByText('Cada hora')).toBeInTheDocument();
    expect(within(tareas).getByText(/02\/12\/2026.*10:00:00/)).toBeInTheDocument();
  });

  it('muestra los estados de tarea en palabras, no en crudo', async () => {
    montar();

    const tareas = await screen.findByRole('list', { name: 'Tareas programadas' });
    expect(within(tareas).getByText(/Correcta/)).toBeInTheDocument();
    expect(within(tareas).getByText(/Sin ejecutar/)).toBeInTheDocument();
    expect(within(tareas).queryByText(/SIN_EJECUCION/)).not.toBeInTheDocument();
  });

  it('el worker que late sin latencia no dice «Sin respuesta»', async () => {
    montar();

    const servicios = await screen.findByRole('list', { name: 'Estado de los servicios' });
    const latido = within(servicios).getByText('Worker (latido)').closest('li') as HTMLElement;
    expect(latido).toHaveTextContent('Activo');
    expect(latido).not.toHaveTextContent('Sin respuesta');
  });

  it('muestra el motivo en vez del botón cuando la tarea no es ejecutable', async () => {
    montar();

    const tareas = await screen.findByRole('list', { name: 'Tareas programadas' });
    const saldo = within(tareas).getByText('saldo-operadora').closest('li') as HTMLElement;
    expect(
      within(saldo).queryByRole('button', { name: 'Ejecutar ahora: saldo-operadora' }),
    ).not.toBeInTheDocument();
    expect(within(saldo).getByText('La ejecuta el worker al arrancar')).toBeInTheDocument();
  });

  it('los detalles largos de servicio y tarea pueden partirse a 360 px', async () => {
    montar();

    const servicios = await screen.findByRole('list', { name: 'Estado de los servicios' });
    expect(within(servicios).getByText(/Sin latidos/)).toHaveClass('break-words');

    const tareas = await screen.findByRole('list', { name: 'Tareas programadas' });
    expect(within(tareas).getByText('La última corrida no dejó registro')).toHaveClass(
      'break-words',
    );
  });

  it('el ADMIN ejecuta una tarea a mano, avisa «Solicitada» y la vuelve a consultar', async () => {
    montar();

    const tareas = await screen.findByRole('list', { name: 'Tareas programadas' });
    fireEvent.click(
      within(tareas).getByRole('button', {
        name: 'Ejecutar ahora: marcar-cuotas-vencidas',
      }),
    );

    await waitFor(() => expect(ejecutarTarea).toHaveBeenCalledWith('marcar-cuotas-vencidas'));
    await waitFor(() => expect(estado).toHaveBeenCalledTimes(2));
    expect(toast.success).toHaveBeenCalledWith(
      'Tarea marcar-cuotas-vencidas solicitada',
      expect.anything(),
    );
  });

  it('el OPERADOR no puede ejecutar tareas a mano', async () => {
    montar('OPERADOR');

    await screen.findByRole('list', { name: 'Tareas programadas' });
    expect(screen.queryByRole('button', { name: /Ejecutar ahora/ })).not.toBeInTheDocument();
  });

  it('un error del API ofrece reintentar', async () => {
    estado.mockRejectedValue(new Error('Sin conexión'));
    montar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    estado.mockResolvedValue(ESTADO);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(
      await screen.findByRole('list', { name: 'Estado de los servicios' }),
    ).toBeInTheDocument();
  });
});
