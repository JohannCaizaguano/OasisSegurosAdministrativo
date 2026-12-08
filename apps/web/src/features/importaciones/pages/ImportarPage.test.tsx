import type { FilaImportacion, ResumenImportacion, VistaPreviaImportacion } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';

import { importacionesApi } from '../api';
import { ImportarPage } from './ImportarPage';

vi.mock('../api', () => ({
  importacionesApi: {
    vistaPrevia: vi.fn(),
    confirmar: vi.fn(),
    plantilla: vi.fn(),
    listar: vi.fn(),
    erroresCsv: vi.fn(),
  },
}));

const vistaPrevia = vi.mocked(importacionesApi.vistaPrevia);
const confirmar = vi.mocked(importacionesApi.confirmar);
const listar = vi.mocked(importacionesApi.listar);

const VISTA_ID = '11111111-1111-4111-8111-111111111111';

const FILA: FilaImportacion = {
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@example.com',
};

const PREVIA: VistaPreviaImportacion = {
  id: VISTA_ID,
  total: 3,
  validas: [FILA, { ...FILA, identificacion: '1710034065', email: 'luis@example.com' }],
  errores: [{ fila: 3, columna: 'email', mensaje: 'El correo no tiene forma de correo' }],
};

const RESUMEN: ResumenImportacion & { resumen: { errores: VistaPreviaImportacion['errores'] } } = {
  id: '22222222-2222-4222-8222-222222222222',
  tipo: 'CLIENTES',
  archivoNombre: 'clientes.xlsx',
  totalFilas: 3,
  importadas: 2,
  conError: 1,
  creadoEn: '2026-12-02T15:00:00.000Z',
  resumen: { errores: PREVIA.errores },
};

function montar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <ImportarPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function elegirClientes() {
  fireEvent.click(screen.getByRole('radio', { name: /Clientes/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
}

function elegirArchivo(archivo: File) {
  fireEvent.change(screen.getByLabelText('Archivo para importar'), {
    target: { files: [archivo] },
  });
}

function archivoValido() {
  return new File(['tipoIdentificacion,identificacion'], 'clientes.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vistaPrevia.mockResolvedValue(PREVIA);
  confirmar.mockResolvedValue(RESUMEN);
  listar.mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 8, total: 0, totalPages: 0 },
  });
});

afterEach(cleanup);

describe('ImportarPage', () => {
  it('no deja avanzar sin elegir el tipo y marca el paso actual', () => {
    montar();

    expect(
      screen.getByRole('heading', { level: 2, name: '¿Qué desea importar?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Historial de importaciones' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Tipo');

    const continuar = screen.getByRole('button', { name: 'Continuar' });
    expect(continuar).toBeDisabled();
    expect(screen.getByText('Elija clientes o pólizas para continuar.')).toBeInTheDocument();
    fireEvent.click(continuar);
    expect(
      screen.getByRole('heading', { level: 2, name: '¿Qué desea importar?' }),
    ).toBeInTheDocument();
  });

  it('rechaza un archivo de más de 5 MB sin llamar al API', () => {
    montar();
    elegirClientes();
    elegirArchivo(new File([new Uint8Array(6 * 1024 * 1024)], 'clientes.xlsx'));

    expect(
      screen.getByText('El archivo supera los 5 MB. Divídalo en partes más pequeñas.'),
    ).toBeInTheDocument();
    const revisar = screen.getByRole('button', { name: 'Revisar archivo' });
    expect(revisar).toBeDisabled();
    fireEvent.click(revisar);
    expect(vistaPrevia).not.toHaveBeenCalled();
  });

  it('rechaza una extensión no permitida sin llamar al API', () => {
    montar();
    elegirClientes();
    elegirArchivo(new File(['%PDF-1.7'], 'clientes.pdf', { type: 'application/pdf' }));

    expect(screen.getByText('El archivo debe ser .xlsx o .csv.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revisar archivo' })).toBeDisabled();
    expect(vistaPrevia).not.toHaveBeenCalled();
  });

  it('la vista previa lista los errores por fila y columna y cuenta las válidas', async () => {
    montar();
    elegirClientes();
    elegirArchivo(archivoValido());
    fireEvent.click(screen.getByRole('button', { name: 'Revisar archivo' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Vista previa' }),
    ).toBeInTheDocument();
    expect(vistaPrevia).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'CLIENTES' }),
      expect.anything(),
    );
    expect(screen.getByText('2 filas válidas de 3')).toBeInTheDocument();

    const tabla = screen.getByRole('table', { name: 'Errores por fila' });
    expect(tabla).toHaveTextContent('3');
    expect(tabla).toHaveTextContent('email');
    expect(tabla).toHaveTextContent('El correo no tiene forma de correo');
    expect(screen.getByRole('button', { name: 'Importar 2 filas válidas' })).toBeEnabled();
  });

  it('confirmar importa y muestra el resumen con el enlace a la lista', async () => {
    montar();
    elegirClientes();
    elegirArchivo(archivoValido());
    fireEvent.click(screen.getByRole('button', { name: 'Revisar archivo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 filas válidas' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Resumen de la importación' }),
    ).toBeInTheDocument();
    expect(confirmar).toHaveBeenCalledWith(VISTA_ID, expect.anything());
    expect(screen.getByTestId('resumen-importadas')).toHaveTextContent('2');
    expect(screen.getByTestId('resumen-con-error')).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: 'Ver clientes' })).toHaveAttribute('href', '/clientes');
    expect(screen.getByRole('table', { name: 'Errores por fila' })).toHaveTextContent(
      'El correo no tiene forma de correo',
    );
  });

  it('al confirmar, el historial se vuelve a pedir para mostrar la importación (m6)', async () => {
    montar();
    await waitFor(() => expect(listar).toHaveBeenCalled());
    const llamadasIniciales = listar.mock.calls.length;

    elegirClientes();
    elegirArchivo(archivoValido());
    fireEvent.click(screen.getByRole('button', { name: 'Revisar archivo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 filas válidas' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Resumen de la importación' }),
      ).toBeInTheDocument(),
    );
    await waitFor(() => expect(listar.mock.calls.length).toBeGreaterThan(llamadasIniciales));
  });

  it('muestra el error de la vista previa y permite reintentar', async () => {
    vistaPrevia.mockRejectedValueOnce(
      new ApiError(
        {
          statusCode: 422,
          code: 'REGLA_NEGOCIO',
          message: 'El archivo no tiene las columnas obligatorias',
        },
        422,
      ),
    );
    montar();
    elegirClientes();
    elegirArchivo(archivoValido());
    fireEvent.click(screen.getByRole('button', { name: 'Revisar archivo' }));

    expect(
      await screen.findByText('El archivo no tiene las columnas obligatorias'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('2 filas válidas de 3')).toBeInTheDocument();
    expect(vistaPrevia).toHaveBeenCalledTimes(2);
  });

  it('un archivo sin filas de datos lo dice y deja elegir otro', async () => {
    vistaPrevia.mockResolvedValue({ id: VISTA_ID, total: 0, validas: [], errores: [] });
    montar();
    elegirClientes();
    elegirArchivo(archivoValido());
    fireEvent.click(screen.getByRole('button', { name: 'Revisar archivo' }));

    expect(await screen.findByText('El archivo no tiene filas de datos')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Elegir otro archivo' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Elija el archivo' })).toBeInTheDocument();
  });
});
