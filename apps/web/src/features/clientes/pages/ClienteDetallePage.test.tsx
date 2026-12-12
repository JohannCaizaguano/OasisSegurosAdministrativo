import type {
  ClienteDetalle,
  Pago,
  Poliza,
  ReciboResumen,
  Rol,
  SolicitudTitular,
} from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pagosApi } from '@/features/pagos/api';
import { polizasApi } from '@/features/polizas/api';
import { recibosApi } from '@/features/recibos/api';
import { titularesApi } from '@/features/titulares/api';
import { usuariosApi } from '@/features/usuarios/api';
import { useAuthStore } from '@/lib/auth-store';

import { clientesApi } from '../api';
import { ClienteDetallePage } from './ClienteDetallePage';

vi.mock('../api', () => ({
  clientesApi: {
    obtener: vi.fn(),
    crearCuenta: vi.fn(),
    listarNotas: vi.fn(),
    crearNota: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({ polizasApi: { listar: vi.fn() } }));
vi.mock('@/features/pagos/api', () => ({ pagosApi: { listar: vi.fn(), obtener: vi.fn() } }));
vi.mock('@/features/recibos/api', () => ({ recibosApi: { listar: vi.fn() } }));
vi.mock('@/features/titulares/api', () => ({
  titularesApi: { listar: vi.fn(), crear: vi.fn(), resolver: vi.fn(), exportacion: vi.fn() },
}));
vi.mock('@/features/usuarios/api', () => ({
  usuariosApi: {
    listarCuentasCliente: vi.fn(),
    restablecerContrasenaCliente: vi.fn(),
    desactivarCuentaCliente: vi.fn(),
    reactivarCuentaCliente: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const CLIENTE: ClienteDetalle = {
  id: '55555555-5555-5555-5555-555555555555',
  tipoIdentificacion: 'CEDULA',
  identificacion: '1710034065',
  nombres: 'Luis',
  apellidos: 'Mora',
  email: 'luis@example.com',
  telefono: '0999999999',
  activo: true,
  tienePolizas: true,
  cuenta: null,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const POLIZA: Poliza = {
  id: '66666666-6666-6666-6666-666666666666',
  numero: 'VEH-2026-0001',
  clienteId: CLIENTE.id,
  aseguradoraId: '77777777-7777-7777-7777-777777777777',
  ramoId: '88888888-8888-8888-8888-888888888888',
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  saldo: '518.40',
  cobertura: null,
  condiciones: null,
  fechaInicio: '2026-01-01',
  fechaFin: '2099-12-31',
  estado: 'VIGENTE',
  clienteNombre: 'Luis Mora',
  aseguradoraNombre: 'Seguros Unidos',
  tienePagosValidados: false,
  enMora: true,
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
};

const PAGO: Pago = {
  id: '99999999-9999-9999-9999-999999999999',
  polizaId: POLIZA.id,
  numeroPoliza: POLIZA.numero,
  monto: '120.00',
  fechaPago: '2026-11-05',
  metodo: 'TRANSFERENCIA',
  referencia: 'TR-0001',
  estado: 'REGISTRADO',
  createdAt: '2026-11-05T12:00:00.000Z',
  updatedAt: '2026-11-05T12:00:00.000Z',
};

const RECIBO: ReciboResumen = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  codigo: 'RC-0A1B2C3D4E5F',
  estado: 'ANCLADO',
  idOnchain: `0x${'1'.repeat(64)}`,
  hashRecibo: `0x${'a'.repeat(64)}`,
  txHash: `0x${'b'.repeat(64)}`,
  creadoEn: '2026-11-05T12:00:00.000Z',
};

const meta = (total: number) => ({ page: 1, pageSize: 50, total, totalPages: 1 });

function montar(rol: Rol = 'ADMIN') {
  useAuthStore.setState({
    accessToken: 'token',
    autenticado: true,
    usuario: {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'admin@oasis.com',
      rol,
      nombre: 'Ada Admin',
      clienteId: null,
    },
  });
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[`/clientes/${CLIENTE.id}`]}>
        <Routes>
          <Route path="/clientes/:id" element={<ClienteDetallePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return cliente;
}

beforeEach(() => {
  vi.mocked(clientesApi.obtener).mockResolvedValue({ ...CLIENTE, cuenta: null });
  vi.mocked(clientesApi.listarNotas).mockResolvedValue([]);
  vi.mocked(usuariosApi.listarCuentasCliente).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 5, total: 0, totalPages: 0 },
  });
  vi.mocked(polizasApi.listar).mockResolvedValue({ data: [POLIZA], meta: meta(1) });
  vi.mocked(pagosApi.listar).mockResolvedValue({ data: [PAGO], meta: meta(1) });
  vi.mocked(pagosApi.obtener).mockResolvedValue({
    ...PAGO,
    aplicaciones: [],
    recibo: null,
  });
  vi.mocked(recibosApi.listar).mockResolvedValue({ data: [RECIBO], meta: meta(1) });
  vi.mocked(titularesApi.listar).mockResolvedValue({
    data: [],
    meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({ accessToken: null, usuario: null, autenticado: false });
});

describe('ClienteDetallePage', () => {
  it('reúne identidad, cartera, pólizas, pagos y contacto del cliente', async () => {
    montar();

    expect(await screen.findByRole('heading', { name: 'Luis Mora' })).toBeInTheDocument();
    expect(screen.getAllByText('1710034065').length).toBeGreaterThan(0);

    const polizas = await screen.findByRole('list', { name: 'Pólizas del cliente' });
    expect(
      within(polizas).getByRole('button', { name: 'Ver la póliza VEH-2026-0001' }),
    ).toBeInTheDocument();
    expect((await screen.findAllByText('$1.500,50')).length).toBeGreaterThan(0);

    const pagos = await screen.findByRole('list', { name: 'Pagos del cliente' });
    expect(within(pagos).getByText('TR-0001')).toBeInTheDocument();
    expect(pagosApi.listar).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: CLIENTE.id }),
    );

    expect(screen.getByRole('link', { name: 'luis@example.com' })).toHaveAttribute(
      'href',
      'mailto:luis@example.com',
    );
  });

  it('muestra las seis secciones: cartera, cuenta, pólizas, pagos, recibos y solicitudes', async () => {
    montar();

    expect(await screen.findByRole('region', { name: 'Cartera del cliente' })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Pólizas del cliente' })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Pagos del cliente' })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Recibos del cliente' })).toBeInTheDocument();
    expect(screen.getByText('Cuenta del portal')).toBeInTheDocument();
    expect(screen.getByText('Solicitudes del titular')).toBeInTheDocument();
    expect(screen.getByText('Sin solicitudes todavía')).toBeInTheDocument();
  });

  it('sin cuenta muestra la insignia «Sin cuenta» y la acción de crearla', async () => {
    montar('ADMIN');

    expect(await screen.findByText('Sin cuenta')).toHaveAttribute('data-estado', 'SIN_CUENTA');
    expect(screen.getByTestId('boton-crear-cuenta')).toBeInTheDocument();
    expect(screen.getByText(/Cree la cuenta con el botón/)).toBeInTheDocument();
  });

  it('con cuenta pendiente de primer ingreso lo dice y ya no ofrece crearla', async () => {
    vi.mocked(clientesApi.obtener).mockResolvedValue({
      ...CLIENTE,
      cuenta: { estado: 'PENDIENTE_PRIMER_INGRESO', email: 'luis@portal.com' },
    });
    montar('ADMIN');

    expect(await screen.findByText('Pendiente de primer ingreso')).toHaveAttribute(
      'data-estado',
      'PENDIENTE_PRIMER_INGRESO',
    );
    expect(screen.getByText(/luis@portal\.com/)).toBeInTheDocument();
    expect(screen.queryByTestId('boton-crear-cuenta')).not.toBeInTheDocument();
  });

  it('el CLIENTE no ve la acción de crear cuenta', async () => {
    montar('CLIENTE');

    expect(await screen.findByRole('heading', { name: 'Luis Mora' })).toBeInTheDocument();
    expect(screen.queryByTestId('boton-crear-cuenta')).not.toBeInTheDocument();
    expect(screen.getByText(/Solo el administrador puede crear la cuenta/)).toBeInTheDocument();
  });

  it('los recibos enlazan a su detalle y a su versión imprimible', async () => {
    montar();

    const recibos = await screen.findByRole('list', { name: 'Recibos del cliente' });
    expect(within(recibos).getByRole('link', { name: RECIBO.codigo })).toHaveAttribute(
      'href',
      `/recibos/${RECIBO.id}`,
    );
    expect(within(recibos).getByRole('link', { name: /imprimir/i })).toHaveAttribute(
      'href',
      `/recibos/${RECIBO.id}/imprimir`,
    );
    expect(recibosApi.listar).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: CLIENTE.id }),
    );
  });

  it('registra una solicitud del titular desde la ficha', async () => {
    const solicitud: SolicitudTitular = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      clienteId: CLIENTE.id,
      clienteNombre: 'Luis Mora',
      tipo: 'ACCESO',
      recibidaEn: '2026-12-02T15:00:00.000Z',
      venceEn: '2026-12-12T15:00:00.000Z',
      estado: 'PENDIENTE',
      resueltaEn: null,
      resueltaPorId: null,
      detalleCliente: null,
      nota: null,
      porVencer: false,
    };
    vi.mocked(titularesApi.crear).mockResolvedValue(solicitud);
    montar();

    fireEvent.click(await screen.findByRole('button', { name: 'Registrar solicitud' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Acceso a sus datos/ }));
    fireEvent.click(screen.getByTestId('boton-registrar-solicitud'));

    await waitFor(() =>
      expect(titularesApi.crear).toHaveBeenCalledWith({
        clienteId: CLIENTE.id,
        tipo: 'ACCESO',
      }),
    );
  });

  it('el saldo de la cartera se actualiza cuando se invalida la consulta de pólizas', async () => {
    const cliente = montar();

    expect(await screen.findByText('$518,40')).toBeInTheDocument();

    vi.mocked(polizasApi.listar).mockResolvedValue({
      data: [{ ...POLIZA, saldo: '398.40' }],
      meta: meta(1),
    });
    await act(async () => {
      await cliente.invalidateQueries({ queryKey: ['polizas'] });
    });

    expect(await screen.findByText('$398,40')).toBeInTheDocument();
    expect(screen.queryByText('$518,40')).not.toBeInTheDocument();
  });

  it('la póliza abre su vista rápida con «Abrir póliza» a su página', async () => {
    montar();

    fireEvent.click(await screen.findByRole('button', { name: 'Ver la póliza VEH-2026-0001' }));
    const dialogo = await screen.findByRole('dialog', { name: /VEH-2026-0001/ });
    expect(within(dialogo).getByRole('link', { name: /Abrir póliza/ })).toHaveAttribute(
      'href',
      `/polizas/${POLIZA.id}`,
    );
  });

  it('el pago abre su vista rápida con «Abrir pago» a su página', async () => {
    montar();

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Ver el pago del 05/11/2026 por $120,00`,
      }),
    );
    const dialogo = await screen.findByRole('dialog', { name: /Pago del 05\/11\/2026/ });
    expect(within(dialogo).getByRole('link', { name: /Abrir pago/ })).toHaveAttribute(
      'href',
      `/pagos/${PAGO.id}`,
    );
    expect(within(dialogo).queryByRole('link', { name: /Abrir recibo/ })).not.toBeInTheDocument();
  });

  it('si el pago tiene recibo, la vista rápida ofrece «Abrir recibo»', async () => {
    vi.mocked(pagosApi.obtener).mockResolvedValue({
      ...PAGO,
      estado: 'VALIDADO',
      aplicaciones: [],
      recibo: {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        codigo: 'RC-0A1B2C3D4E5F',
        estado: 'ANCLADO',
      },
    });
    montar();

    fireEvent.click(
      await screen.findByRole('button', {
        name: `Ver el pago del 05/11/2026 por $120,00`,
      }),
    );
    const dialogo = await screen.findByRole('dialog', { name: /Pago del 05\/11\/2026/ });
    expect(await within(dialogo).findByRole('link', { name: /Abrir recibo/ })).toHaveAttribute(
      'href',
      '/recibos/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    );
  });

  it('el ADMIN ve acciones rápidas de cuenta del portal cuando el cliente tiene cuenta (HU-60)', async () => {
    const cuentaId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    vi.mocked(clientesApi.obtener).mockResolvedValue({
      ...CLIENTE,
      cuenta: { estado: 'ACTIVA', email: 'luis@example.com' },
    });
    vi.mocked(usuariosApi.listarCuentasCliente).mockResolvedValue({
      data: [
        {
          id: cuentaId,
          email: 'luis@example.com',
          nombre: 'Luis Mora',
          activo: true,
          debeCambiarContrasena: false,
          clienteId: CLIENTE.id,
          clienteNombre: 'Luis Mora',
          clienteIdentificacion: CLIENTE.identificacion,
          clienteActivo: true,
          createdAt: '2026-10-01T12:00:00.000Z',
        },
      ],
      meta: { page: 1, pageSize: 5, total: 1, totalPages: 1 },
    });
    vi.mocked(usuariosApi.restablecerContrasenaCliente).mockResolvedValue({
      contrasenaTemporal: 'Rapida.Temp1',
      correoEnviado: true,
    });
    montar('ADMIN');

    const btnRestablecer = await screen.findByRole('button', { name: 'Restablecer contraseña' });
    expect(screen.getByRole('button', { name: 'Desactivar cuenta' })).toBeInTheDocument();

    fireEvent.click(btnRestablecer);
    const confirmacion = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Restablecer' }));

    expect(await screen.findByText('Rapida.Temp1')).toBeInTheDocument();
    expect(usuariosApi.restablecerContrasenaCliente).toHaveBeenCalledWith(cuentaId);
  });

  it('muestra dirección, contacto alterno y representante legal en Contacto solo cuando existen (HU-54 y HU-82)', async () => {
    vi.mocked(clientesApi.obtener).mockResolvedValue({
      ...CLIENTE,
      direccion: 'Av. 6 de Diciembre y Portugal',
      contactoAlterno: 'Pedro Mora 0981112222',
      representanteLegal: 'Elena Ruiz',
      cuenta: null,
    });
    montar();

    expect(await screen.findByText('Av. 6 de Diciembre y Portugal')).toBeInTheDocument();
    expect(screen.getByText('Pedro Mora 0981112222')).toBeInTheDocument();
    expect(screen.getByText('Elena Ruiz')).toBeInTheDocument();
  });

  it('lista y permite agregar notas de gestión del cliente (HU-82)', async () => {
    vi.mocked(clientesApi.listarNotas).mockResolvedValue([
      {
        id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        clienteId: CLIENTE.id,
        autorId: '11111111-1111-1111-1111-111111111111',
        autorNombre: 'Ada Admin',
        contenido: 'Prefiere contacto por la mañana.',
        creadoEn: '2026-12-07T10:30:00.000Z',
      },
    ]);
    vi.mocked(clientesApi.crearNota).mockResolvedValue({
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      clienteId: CLIENTE.id,
      autorId: '11111111-1111-1111-1111-111111111111',
      autorNombre: 'Ada Admin',
      contenido: 'Se confirmó renovación para enero.',
      creadoEn: '2026-12-07T11:00:00.000Z',
    });
    montar();

    expect(await screen.findByText('Notas de gestión')).toBeInTheDocument();
    expect(await screen.findByText('Prefiere contacto por la mañana.')).toBeInTheDocument();
    expect(screen.getByText('Ada Admin')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nueva nota'), {
      target: { value: 'Se confirmó renovación para enero.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar nota' }));

    await waitFor(() =>
      expect(clientesApi.crearNota).toHaveBeenCalledWith(CLIENTE.id, {
        contenido: 'Se confirmó renovación para enero.',
      }),
    );
  });

  it('permite seleccionar datos en tarjetas de póliza y filas de pagos recientes', async () => {
    montar();

    const tarjetaPoliza = await screen.findByRole('button', {
      name: `Ver la póliza ${POLIZA.numero}`,
    });
    const filaPago = await screen.findByRole('button', {
      name: /Ver el pago del 05\/11\/2026/,
    });

    expect(tarjetaPoliza).toHaveClass('select-text');
    expect(filaPago).toHaveClass('select-text');
  });
});
