import type { ClienteDetalle, CuentaClienteRespuesta } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientesApi } from '../api';
import { CrearCuentaDialog } from './CrearCuentaDialog';

vi.mock('../api', () => ({ clientesApi: { crearCuenta: vi.fn() } }));

const crearCuenta = vi.mocked(clientesApi.crearCuenta);

const CLIENTE: ClienteDetalle = {
  id: '55555555-5555-4555-8555-555555555555',
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Luis',
  apellidos: 'Mora',
  email: 'luis@example.com',
  activo: true,
  tienePolizas: true,
  cuenta: null,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

function respuesta(correoEnviado = true): CuentaClienteRespuesta {
  return {
    usuario: {
      id: '11111111-1111-4111-8111-111111111111',
      email: CLIENTE.email,
      nombre: 'Luis Mora',
      rol: 'CLIENTE',
      activo: true,
      createdAt: '2026-12-01T12:00:00.000Z',
      updatedAt: '2026-12-01T12:00:00.000Z',
    },
    contrasenaTemporal: 'Temp.Clave123',
    correoEnviado,
  };
}

/** El diálogo es controlado: el arnés lo cierra y lo vuelve a abrir como la ficha. */
function Harness() {
  const [abierto, setAbierto] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Abrir de nuevo
      </button>
      <CrearCuentaDialog cliente={CLIENTE} abierto={abierto} alCambiarAbierto={setAbierto} />
    </>
  );
}

function montar() {
  const cliente = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <Harness />
    </QueryClientProvider>,
  );
}

function crear() {
  fireEvent.click(screen.getByTestId('boton-crear-cuenta'));
}

beforeEach(() => {
  criarClipboard();
  crearCuenta.mockResolvedValue(respuesta());
});

function criarClipboard() {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CrearCuentaDialog (HU-05, D1)', () => {
  it('muestra la contraseña temporal una sola vez, con el aviso y el resultado del correo', async () => {
    montar();
    crear();

    expect(await screen.findByTestId('contrasena-temporal')).toHaveTextContent('Temp.Clave123');
    expect(screen.getByText(/No se volverá a mostrar/)).toBeInTheDocument();
    expect(screen.getByTestId('resultado-correo')).toHaveTextContent('Enviada a l…@example.com');
    expect(crearCuenta).toHaveBeenCalledWith(CLIENTE.id, { email: undefined });
  });

  it('al cerrarse, la contraseña deja de mostrarse y no vuelve al abrirlo de nuevo', async () => {
    montar();
    crear();
    await screen.findByTestId('contrasena-temporal');

    fireEvent.click(screen.getByTestId('boton-listo-cuenta'));

    await waitFor(() =>
      expect(screen.queryByTestId('contrasena-temporal')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText('Temp.Clave123')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir de nuevo' }));

    expect(await screen.findByLabelText('Correo de la cuenta (opcional)')).toHaveValue('');
    expect(screen.queryByTestId('contrasena-temporal')).not.toBeInTheDocument();
    expect(screen.queryByText('Temp.Clave123')).not.toBeInTheDocument();
  });

  it('si el correo no salió, dice que la entregue por otro medio', async () => {
    crearCuenta.mockResolvedValue(respuesta(false));
    montar();
    crear();

    expect(await screen.findByTestId('resultado-correo')).toHaveTextContent(
      'El cliente no tiene correo: entréguela por otro medio',
    );
  });

  it('copia la contraseña al portapapeles y lo confirma', async () => {
    montar();
    crear();
    await screen.findByTestId('contrasena-temporal');

    fireEvent.click(screen.getByRole('button', { name: /Copiar/ }));

    await waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Temp.Clave123'),
    );
    expect(await screen.findByRole('button', { name: /Copiada/ })).toBeInTheDocument();
  });

  it('un correo con forma inválida no llega al API', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Correo de la cuenta (opcional)'), {
      target: { value: 'no-es-un-correo' },
    });
    crear();

    expect(await screen.findByText('Correo electrónico inválido')).toBeInTheDocument();
    expect(crearCuenta).not.toHaveBeenCalled();
  });

  it('acepta un correo alternativo y lo envía', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Correo de la cuenta (opcional)'), {
      target: { value: 'Portal@Example.com' },
    });
    crear();

    await waitFor(() =>
      expect(crearCuenta).toHaveBeenCalledWith(CLIENTE.id, { email: 'portal@example.com' }),
    );
  });
});
