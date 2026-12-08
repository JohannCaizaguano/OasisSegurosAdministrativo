import type { RegistroBitacora, RespuestaPaginada } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { auditoriaApi } from '../api';
import { BitacoraPage } from './BitacoraPage';

vi.mock('../api', () => ({
  auditoriaApi: {
    listar: vi.fn(),
    listarUsuarios: vi.fn(),
    exportar: vi.fn(),
  },
}));

const listar = vi.mocked(auditoriaApi.listar);
const listarUsuarios = vi.mocked(auditoriaApi.listarUsuarios);
const exportar = vi.mocked(auditoriaApi.exportar);

const REGISTRO: RegistroBitacora = {
  id: '11111111-1111-1111-1111-111111111111',
  usuarioId: '22222222-2222-2222-2222-222222222222',
  usuarioEmail: 'operador@oasis.com',
  accion: 'INICIAR_SESION',
  entidad: 'Usuario',
  entidadId: '22222222-2222-2222-2222-222222222222',
  ip: '10.0.0.1',
  detalle: { metodo: 'POST', ruta: '/api/v1/auth/login', requestId: 'req-1' },
  creadoEn: '2026-10-01T15:30:00.000Z',
};

function respuesta(
  items: RegistroBitacora[],
  meta: Partial<RespuestaPaginada<RegistroBitacora>['meta']> = {},
): RespuestaPaginada<RegistroBitacora> {
  return {
    data: items,
    meta: { page: 1, pageSize: 6, total: items.length, totalPages: 1, ...meta },
  };
}

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <BitacoraPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  listarUsuarios.mockResolvedValue([]);
  exportar.mockResolvedValue({
    contenido: new Blob(['creadoEn;accion']),
    nombre: 'bitacora.csv',
  });
});

afterEach(cleanup);

describe('BitacoraPage', () => {
  it('muestra cada registro con la acción en español y la hora de Ecuador', async () => {
    listar.mockResolvedValue(respuesta([REGISTRO]));
    montar();

    expect(await screen.findByText('Inicio de sesión')).toBeInTheDocument();
    expect(screen.getByText('operador@oasis.com')).toBeInTheDocument();
    expect(screen.getByText(/10:30:00/)).toBeInTheDocument();
    expect(listar).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 6 }));
  });

  it('traduce la acción de cambio de estado de una póliza', async () => {
    listar.mockResolvedValue(
      respuesta([{ ...REGISTRO, accion: 'CAMBIAR_ESTADO', entidad: 'Poliza' }]),
    );
    montar();

    expect(await screen.findByText('Cambio de estado')).toBeInTheDocument();
  });

  it('muestra la etiqueta legible de la tarea del sistema', async () => {
    listar.mockResolvedValue(
      respuesta([{ ...REGISTRO, accion: 'CREAR', entidad: 'TareaSistema' }]),
    );
    montar();

    expect(await screen.findByText(/Tarea del sistema/)).toBeInTheDocument();
  });

  it('pagina de 6 en 6 con números y «Mostrando a–b de n»', async () => {
    listar.mockResolvedValue(respuesta([REGISTRO], { total: 45, totalPages: 8 }));
    montar();

    await screen.findByText('Inicio de sesión');
    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 1–6 de 45');

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    await waitFor(() =>
      expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 6 })),
    );
  });

  it('al elegir una fecha desde vuelve a la página 1 y filtra', async () => {
    listar.mockResolvedValue(respuesta([REGISTRO], { total: 45, totalPages: 8 }));
    montar();

    await screen.findByText('Inicio de sesión');
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));
    await waitFor(() =>
      expect(listar).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })),
    );

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-10-01' } });

    await waitFor(() =>
      expect(listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, desde: '2026-10-01' }),
      ),
    );
  });

  it('agrupa los eventos por día en una línea de tiempo', async () => {
    listar.mockResolvedValue(respuesta([REGISTRO]));
    montar();

    expect(
      await screen.findByRole('heading', { level: 3, name: '01/10/2026' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Eventos del 01/10/2026' })).toBeInTheDocument();
  });

  it('despliega el detalle del evento con su IP y sus datos extra', async () => {
    listar.mockResolvedValue(respuesta([REGISTRO]));
    montar();

    const boton = await screen.findByRole('button', { name: /Ver detalle/ });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(boton);

    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('req-1')).toBeVisible();
    expect(screen.getByText('10.0.0.1')).toBeInTheDocument();
  });

  it('muestra el aviso cuando no hay registros', async () => {
    listar.mockResolvedValue(respuesta([]));
    montar();

    expect(await screen.findByText('No hay registros con estos filtros')).toBeInTheDocument();
  });

  it('exporta a CSV respetando los filtros activos (HU-85)', async () => {
    listar.mockResolvedValue(respuesta([REGISTRO]));
    montar();

    await screen.findByText('Inicio de sesión');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-10-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    await waitFor(() =>
      expect(exportar).toHaveBeenCalledWith(
        expect.objectContaining({ desde: '2026-10-01', accion: undefined, usuarioId: undefined }),
      ),
    );
  });

  it('muestra «Sistema» cuando el registro no tiene usuario asociado (HU-66)', async () => {
    listar.mockResolvedValue(
      respuesta([
        {
          ...REGISTRO,
          usuarioId: null,
          usuario: null,
          usuarioEmail: null,
          accion: 'CAMBIAR_ESTADO',
          entidad: 'Poliza',
        },
      ]),
    );
    montar();

    expect(await screen.findByText('Sistema')).toBeInTheDocument();
  });
});
