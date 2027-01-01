import type {
  Aseguradora,
  FilaPagoAseguradora,
  ResultadoValidacionCarga,
  VistaPreviaImportacion,
} from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { importacionesApi, type ResumenImportacionDetallado } from '@/features/importaciones/api';
import { polizasApi } from '@/features/polizas/api';

import { CargaAseguradoraPage } from './CargaAseguradoraPage';

vi.mock('@/features/importaciones/api', () => ({
  importacionesApi: {
    vistaPrevia: vi.fn(),
    confirmar: vi.fn(),
    validarPagosDeCarga: vi.fn(),
    plantilla: vi.fn(),
    listar: vi.fn(),
    erroresCsv: vi.fn(),
  },
}));
vi.mock('@/features/polizas/api', () => ({
  polizasApi: { aseguradoras: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const vistaPrevia = vi.mocked(importacionesApi.vistaPrevia);
const confirmar = vi.mocked(importacionesApi.confirmar);
const validarPagosDeCarga = vi.mocked(importacionesApi.validarPagosDeCarga);
const plantilla = vi.mocked(importacionesApi.plantilla);
const listarAseguradoras = vi.mocked(polizasApi.aseguradoras);

const ASEGURADORA_ID = '44444444-4444-4444-8444-444444444444';
const VISTA_ID = '11111111-1111-4111-8111-111111111111';
const IMPORTACION_ID = '22222222-2222-4222-8222-222222222222';
const POLIZA_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const POLIZA_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PAGO_OK_ID = '77777777-7777-4777-8777-777777777777';
const PAGO_FAIL_ID = '88888888-8888-4888-8888-888888888888';
const RECIBO_OK_ID = '99999999-9999-4999-8999-999999999999';

const ASEGURADORAS: Aseguradora[] = [
  {
    id: ASEGURADORA_ID,
    nombre: 'Seguros Unidos S.A.',
    ruc: '1790016919001',
    activo: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    nombre: 'Aseguradora Inactiva',
    ruc: '1790016919002',
    activo: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const FILA_UNICA: FilaPagoAseguradora = {
  identificacionCliente: '1710034065',
  ramo: 'Vehículos',
  fechaCobro: '2026-10-15',
  monto: '120.00',
  referencia: 'DEB-001',
};

const FILA_AMBIGUA: FilaPagoAseguradora = {
  identificacionCliente: '1710034065',
  ramo: 'Vida',
  fechaCobro: '2026-10-16',
  monto: '80.50',
  referencia: 'DEB-002',
  candidatas: [
    {
      id: POLIZA_A_ID,
      numero: 'POL-2026-00001',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-12-31',
      primaTotal: '960.00',
    },
    {
      id: POLIZA_B_ID,
      numero: 'POL-2026-00002',
      fechaInicio: '2026-03-01',
      fechaFin: '2027-02-28',
      primaTotal: '500.00',
    },
  ],
};

// Fila 2: válida única; Fila 3: error RN-22; Fila 4: válida con 2 candidatas (RN-23).
const PREVIA_CON_AMBIGUA: VistaPreviaImportacion = {
  id: VISTA_ID,
  total: 3,
  aseguradoraId: ASEGURADORA_ID,
  validas: [FILA_UNICA, FILA_AMBIGUA],
  errores: [
    {
      fila: 3,
      columna: 'referencia',
      mensaje: 'Ya existe un pago registrado con esta referencia en la póliza (RN-22)',
    },
  ],
};

const RESUMEN_CONFIRMACION: ResumenImportacionDetallado = {
  id: IMPORTACION_ID,
  tipo: 'PAGOS_ASEGURADORA',
  archivoNombre: 'notificacion-octubre.xlsx',
  totalFilas: 3,
  importadas: 2,
  conError: 1,
  creadoEn: '2026-10-17T12:00:00.000Z',
  resumen: {
    errores: PREVIA_CON_AMBIGUA.errores,
    pagoIds: [PAGO_OK_ID, PAGO_FAIL_ID],
  },
};

const RESULTADO_VALIDACION: ResultadoValidacionCarga = {
  validados: [{ pagoId: PAGO_OK_ID, reciboId: RECIBO_OK_ID, codigo: 'REC-2026-00041' }],
  fallidos: [
    {
      pagoId: PAGO_FAIL_ID,
      motivo: 'SALDO_INSUFICIENTE',
      mensaje: 'El monto supera el saldo pendiente de la póliza (RN-02)',
    },
  ],
};

function montar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <CargaAseguradoraPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function archivoValido() {
  return new File(['identificacionCliente,ramo,fechaCobro,monto,referencia'], 'notificacion.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function seleccionarAseguradoraYArchivo() {
  const trigger = await screen.findByTestId('select-aseguradora-carga');
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole('option', { name: 'Seguros Unidos S.A.' }));
  fireEvent.change(screen.getByLabelText('Archivo de notificación de pagos'), {
    target: { files: [archivoValido()] },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  listarAseguradoras.mockResolvedValue({
    data: ASEGURADORAS,
    meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
  });
  vistaPrevia.mockResolvedValue(PREVIA_CON_AMBIGUA);
  confirmar.mockResolvedValue(RESUMEN_CONFIRMACION);
  validarPagosDeCarga.mockResolvedValue(RESULTADO_VALIDACION);
  plantilla.mockResolvedValue({
    contenido: new Blob(['plantilla']),
    nombre: 'plantilla-pagos-aseguradora.xlsx',
  });
});

afterEach(cleanup);

describe('CargaAseguradoraPage (HU-50)', () => {
  it('muestra solo aseguradoras activas, descarga plantillas y exige aseguradora + archivo', async () => {
    montar();

    const revisar = screen.getByRole('button', { name: 'Revisar archivo' });
    expect(revisar).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Descargar Excel/ }));
    await waitFor(() =>
      expect(plantilla).toHaveBeenCalledWith(
        { tipo: 'PAGOS_ASEGURADORA', formato: 'xlsx' },
        expect.anything(),
      ),
    );

    fireEvent.click(screen.getByTestId('select-aseguradora-carga'));
    expect(await screen.findByRole('option', { name: 'Seguros Unidos S.A.' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Aseguradora Inactiva' })).not.toBeInTheDocument();
  });

  it('rechaza archivos que no sean .xlsx/.csv o superen 5 MB sin llamar al API', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Archivo de notificación de pagos'), {
      target: {
        files: [new File(['%PDF'], 'reporte.pdf', { type: 'application/pdf' })],
      },
    });
    expect(screen.getByText('El archivo debe ser .xlsx o .csv.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revisar archivo' })).toBeDisabled();
    expect(vistaPrevia).not.toHaveBeenCalled();
  });

  it('permite resolver filas ambiguas (RN-23), confirmar y validar en bloque con una sola confirmación', async () => {
    montar();
    await seleccionarAseguradoraYArchivo();

    fireEvent.click(screen.getByRole('button', { name: 'Revisar archivo' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Vista previa de pagos' }),
    ).toBeInTheDocument();
    expect(vistaPrevia).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'PAGOS_ASEGURADORA',
        aseguradoraId: ASEGURADORA_ID,
      }),
      expect.anything(),
    );

    // Errores y filas válidas visibles.
    expect(screen.getByText('2 filas válidas de 3')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Errores por fila' })).toHaveTextContent('RN-22');

    // La fila 4 tiene 2 candidatas: Confirmar queda deshabilitado hasta elegir la póliza.
    const botonConfirmar = screen.getByRole('button', { name: 'Confirmar 2 pagos' });
    expect(botonConfirmar).toBeDisabled();

    fireEvent.click(screen.getByTestId('select-poliza-fila-4'));
    fireEvent.click(await screen.findByRole('option', { name: /POL-2026-00002/ }));
    expect(botonConfirmar).toBeEnabled();

    fireEvent.click(botonConfirmar);

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Carga confirmada' }),
    ).toBeInTheDocument();
    expect(confirmar).toHaveBeenCalledWith(
      { id: VISTA_ID, resoluciones: { '4': POLIZA_B_ID } },
      expect.anything(),
    );
    expect(screen.getByTestId('carga-resumen-importadas')).toHaveTextContent('2');
    expect(screen.getByTestId('carga-resumen-con-error')).toHaveTextContent('1');

    // Paso 3 -> AlertDialog de una sola confirmación -> Paso 4 (Resultado).
    fireEvent.click(screen.getByRole('button', { name: 'Validar los 2 pagos' }));
    const alerta = await screen.findByRole('alertdialog');
    expect(alerta).toHaveTextContent('Validar pagos de la carga');
    fireEvent.click(within(alerta).getByRole('button', { name: 'Confirmar validación' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Resultado de la validación' }),
    ).toBeInTheDocument();
    expect(validarPagosDeCarga).toHaveBeenCalledWith(IMPORTACION_ID);
    expect(screen.getByTestId('carga-validados-total')).toHaveTextContent('1');
    expect(screen.getByTestId('carga-fallidos-total')).toHaveTextContent('1');

    const seccionValidados = screen.getByRole('region', { name: 'Pagos validados' });
    expect(seccionValidados).toHaveTextContent('REC-2026-00041');
    expect(within(seccionValidados).getByRole('link', { name: 'Ver pago' })).toHaveAttribute(
      'href',
      `/pagos/${PAGO_OK_ID}`,
    );

    const seccionFallidos = screen.getByRole('region', { name: 'Pagos fallidos' });
    expect(seccionFallidos).toHaveTextContent('SALDO_INSUFICIENTE');
    expect(seccionFallidos).toHaveTextContent(
      'El monto supera el saldo pendiente de la póliza (RN-02)',
    );
    expect(within(seccionFallidos).getByRole('link', { name: 'Ver pago' })).toHaveAttribute(
      'href',
      `/pagos/${PAGO_FAIL_ID}`,
    );
  });
});
