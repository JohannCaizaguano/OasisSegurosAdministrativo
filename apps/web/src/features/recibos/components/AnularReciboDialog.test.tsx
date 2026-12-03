import type { Rol } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import { recibosApi } from '../api';
import { RECIBO_ID, reciboDetalle } from '../test-datos';
import { AnularReciboDialog } from './AnularReciboDialog';

vi.mock('../api', () => ({
  recibosApi: { anular: vi.fn(), obtener: vi.fn(), ultimoReintento: vi.fn(), quienAnulo: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const MOTIVO = 'Pago duplicado en el mismo día';

function montar(rol: Rol, estado: 'ANCLADO' | 'PENDIENTE_ANCLAJE' = 'ANCLADO') {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: { id: 'u1', email: `${rol.toLowerCase()}@oasis.com`, nombre: rol, rol },
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <AnularReciboDialog recibo={reciboDetalle({ estado, ancladoEn: null })} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(recibosApi.anular).mockResolvedValue(
    reciboDetalle({
      estado: 'ANULADO',
      motivoAnulacion: MOTIVO,
      anuladoEn: '2026-12-02T16:00:00.000Z',
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('AnularReciboDialog', () => {
  it('solo el ADMIN ve «Anular recibo», y solo con el recibo anclado', () => {
    montar('ADMIN');
    expect(screen.getByRole('button', { name: 'Anular recibo' })).toBeInTheDocument();
  });

  it('el OPERADOR no ve «Anular recibo»', () => {
    montar('OPERADOR');
    expect(screen.queryByRole('button', { name: 'Anular recibo' })).not.toBeInTheDocument();
  });

  it('no se ofrece en un recibo que no está anclado', () => {
    montar('ADMIN', 'PENDIENTE_ANCLAJE');
    expect(screen.queryByRole('button', { name: 'Anular recibo' })).not.toBeInTheDocument();
  });

  it('explica la consecuencia, avisa de los datos personales y exige un motivo de 10 a 300', async () => {
    montar('ADMIN');
    fireEvent.click(screen.getByRole('button', { name: 'Anular recibo' }));

    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('El cliente lo verá en su portal.');
    expect(dialogo).toHaveTextContent('La acción no se puede deshacer.');
    expect(dialogo).toHaveTextContent(/no incluya datos personales/i);

    const confirmar = screen.getByTestId('confirmar-anular');
    expect(confirmar).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Motivo de la anulación'), {
      target: { value: 'corto' },
    });
    expect(confirmar).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Motivo de la anulación'), {
      target: { value: MOTIVO },
    });
    expect(confirmar).toBeEnabled();

    fireEvent.click(confirmar);
    await waitFor(() =>
      expect(recibosApi.anular).toHaveBeenCalledWith(RECIBO_ID, {
        confirmado: true,
        motivo: MOTIVO,
      }),
    );
  });

  it('muestra el mensaje del API si la anulación se rechaza', async () => {
    vi.mocked(recibosApi.anular).mockRejectedValue(
      new ApiError(
        {
          statusCode: 422,
          code: 'REGLA_NEGOCIO',
          message: 'El recibo no está anclado',
          details: { motivo: 'RECIBO_NO_ANCLADO' },
        },
        422,
      ),
    );
    montar('ADMIN');
    fireEvent.click(screen.getByRole('button', { name: 'Anular recibo' }));
    fireEvent.change(await screen.findByLabelText('Motivo de la anulación'), {
      target: { value: MOTIVO },
    });
    fireEvent.click(screen.getByTestId('confirmar-anular'));

    expect(await screen.findByRole('alert')).toHaveTextContent('El recibo no está anclado');
  });
});
