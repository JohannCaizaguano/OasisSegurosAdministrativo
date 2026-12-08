import { MAX_TAMANO_ARCHIVO_BYTES, type DocumentoPoliza } from '@oasis/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { portalApi } from '@/features/portal/api';

import { polizasApi } from '../api';
import { DocumentosPolizaCard } from './DocumentosPolizaCard';

vi.mock('../api', () => ({
  polizasApi: {
    documentos: vi.fn(),
    subirDocumento: vi.fn(),
    descargarDocumento: vi.fn(),
    desactivarDocumento: vi.fn(),
  },
}));
vi.mock('@/features/portal/api', () => ({
  portalApi: {
    documentosPoliza: vi.fn(),
    descargarDocumentoPoliza: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const POLIZA_ID = '55555555-5555-4555-8555-555555555555';

const DOC: DocumentoPoliza = {
  id: '88888888-8888-4888-8888-888888888888',
  polizaId: POLIZA_ID,
  nombreOriginal: 'endoso-2026.pdf',
  tipoMime: 'application/pdf',
  tamanoBytes: 256 * 1024,
  activo: true,
  creadoEn: '2026-06-15T15:00:00.000Z',
};

function montar(modo: 'personal' | 'portal' = 'personal') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <DocumentosPolizaCard polizaId={POLIZA_ID} modo={modo} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(polizasApi.documentos).mockResolvedValue([DOC]);
  vi.mocked(portalApi.documentosPoliza).mockResolvedValue([DOC]);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DocumentosPolizaCard (HU-70)', () => {
  it('en modo personal lista los documentos y permite descargar y desactivar con confirmación', async () => {
    vi.mocked(polizasApi.descargarDocumento).mockResolvedValue({
      contenido: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      nombre: 'endoso-2026.pdf',
    });
    vi.mocked(polizasApi.desactivarDocumento).mockResolvedValue({ ...DOC, activo: false });

    montar('personal');

    expect(await screen.findByText('endoso-2026.pdf')).toBeInTheDocument();
    expect(screen.getByText(/256 KB/)).toBeInTheDocument();
    expect(screen.getByText(/15\/06\/2026/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Descargar endoso-2026.pdf' }));
    await waitFor(() =>
      expect(polizasApi.descargarDocumento).toHaveBeenCalledWith(POLIZA_ID, DOC.id),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Desactivar endoso-2026.pdf' }));
    const confirmacion = screen.getByRole('alertdialog', { name: /Desactivar documento/ });
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Desactivar' }));

    await waitFor(() =>
      expect(polizasApi.desactivarDocumento).toHaveBeenCalledWith(POLIZA_ID, DOC.id),
    );
  });

  it('valida tipo permitido y tamaño máximo de 5 MB antes de enviar', async () => {
    montar('personal');
    await screen.findByText('endoso-2026.pdf');

    const input = screen.getByLabelText('Adjuntar documento (PDF, JPG o PNG hasta 5 MB)');

    const invalido = new File(['hola'], 'nota.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [invalido] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/PDF, JPG o PNG/);
    expect(polizasApi.subirDocumento).not.toHaveBeenCalled();

    const grande = new File([new Uint8Array(MAX_TAMANO_ARCHIVO_BYTES + 1)], 'grande.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(input, { target: { files: [grande] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/5 MB/);
    expect(polizasApi.subirDocumento).not.toHaveBeenCalled();
  });

  it('sube un archivo PDF válido al API del personal', async () => {
    vi.mocked(polizasApi.subirDocumento).mockResolvedValue(DOC);
    montar('personal');
    await screen.findByText('endoso-2026.pdf');

    const input = screen.getByLabelText('Adjuntar documento (PDF, JPG o PNG hasta 5 MB)');
    const valido = new File(['%PDF-1.4'], 'poliza.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [valido] } });

    await waitFor(() => expect(polizasApi.subirDocumento).toHaveBeenCalledWith(POLIZA_ID, valido));
  });

  it('en modo portal es de solo lectura y descarga usando el endpoint del cliente', async () => {
    vi.mocked(portalApi.descargarDocumentoPoliza).mockResolvedValue({
      contenido: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      nombre: 'endoso-2026.pdf',
    });

    montar('portal');

    expect(await screen.findByText('endoso-2026.pdf')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Adjuntar documento/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Desactivar/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Descargar endoso-2026.pdf' }));
    await waitFor(() =>
      expect(portalApi.descargarDocumentoPoliza).toHaveBeenCalledWith(POLIZA_ID, DOC.id),
    );
  });
});
