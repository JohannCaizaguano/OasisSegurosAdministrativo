import type { DocumentoPoliza } from '@oasis/shared';

import type { AlmacenArchivosPort } from '../../../../shared-kernel/almacen-archivos.port';
import { NoEncontradoError, ProhibidoError } from '../../../../shared-kernel/domain-error';
import { Poliza } from '../../domain/poliza';
import type {
  DocumentoPolizaConRuta,
  PolizasRepositoryPort,
} from '../ports/polizas.repository.port';
import {
  AdjuntarDocumentoPolizaUseCase,
  DesactivarDocumentoPolizaUseCase,
  DescargarDocumentoPolizaUseCase,
  ListarDocumentosPolizaUseCase,
} from './documentos-poliza.use-cases';

const POLIZA_ID = '11111111-1111-4111-8111-111111111111';
const DOC_ID = '22222222-2222-4222-8222-222222222222';
const CLIENTE_ID = '33333333-3333-4333-8333-333333333333';
const USUARIO_ID = '44444444-4444-4444-8444-444444444444';

const POLIZA = Poliza.reconstituir({
  id: POLIZA_ID,
  numero: 'POL-2026-00001',
  clienteId: CLIENTE_ID,
  aseguradoraId: '55555555-5555-4555-8555-555555555555',
  ramoId: '66666666-6666-4666-8666-666666666666',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  primaTotal: '500.00',
  saldo: '500.00',
  fechaInicio: '2026-01-01',
  fechaFin: '2026-12-31',
  estado: 'VIGENTE',
  cobertura: null,
  condiciones: null,
  tienePagosValidados: false,
  enMora: false,
  createdAt: '2026-12-07T00:00:00.000Z',
  updatedAt: '2026-12-07T00:00:00.000Z',
});

const DOC: DocumentoPolizaConRuta = {
  id: DOC_ID,
  polizaId: POLIZA_ID,
  nombreOriginal: 'endoso.pdf',
  tipoMime: 'application/pdf',
  tamanoBytes: 128,
  rutaAlmacen: 'polizas/abc.pdf',
  activo: true,
  creadoEn: '2026-12-07T00:00:00.000Z',
};

const DOC_PUBLICO: DocumentoPoliza = {
  id: DOC.id,
  polizaId: DOC.polizaId,
  nombreOriginal: DOC.nombreOriginal,
  tipoMime: DOC.tipoMime,
  tamanoBytes: DOC.tamanoBytes,
  activo: DOC.activo,
  creadoEn: DOC.creadoEn,
};

function crearDobles() {
  const polizas: jest.Mocked<
    Pick<
      PolizasRepositoryPort,
      | 'buscarPorId'
      | 'crearDocumento'
      | 'listarDocumentosActivos'
      | 'buscarDocumentoActivo'
      | 'desactivarDocumento'
    >
  > = {
    buscarPorId: jest.fn().mockResolvedValue(POLIZA),
    crearDocumento: jest.fn().mockResolvedValue(DOC_PUBLICO),
    listarDocumentosActivos: jest.fn().mockResolvedValue([DOC_PUBLICO]),
    buscarDocumentoActivo: jest.fn().mockResolvedValue(DOC),
    desactivarDocumento: jest.fn().mockResolvedValue({ ...DOC_PUBLICO, activo: false }),
  };

  const almacen: jest.Mocked<AlmacenArchivosPort> = {
    guardar: jest.fn().mockResolvedValue({
      rutaAlmacen: 'polizas/abc.pdf',
      tipoMime: 'application/pdf',
      tamanoBytes: 128,
    }),
    leer: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4')),
    eliminar: jest.fn().mockResolvedValue(undefined),
  };

  return { polizas, almacen };
}

describe('Casos de uso de documentos de póliza (HU-70)', () => {
  it('adjunta un documento válido guardándolo en almacén y BD', async () => {
    const { polizas, almacen } = crearDobles();
    const useCase = new AdjuntarDocumentoPolizaUseCase(
      polizas as unknown as PolizasRepositoryPort,
      almacen,
    );

    const resultado = await useCase.ejecutar({
      polizaId: POLIZA_ID,
      usuarioId: USUARIO_ID,
      nombreOriginal: 'endoso.pdf',
      contenido: Buffer.from('%PDF-1.4'),
    });

    expect(resultado).toEqual(DOC_PUBLICO);
    expect(almacen.guardar).toHaveBeenCalledWith(expect.any(Buffer), 'polizas');
    expect(polizas.crearDocumento).toHaveBeenCalledWith(
      expect.objectContaining({
        polizaId: POLIZA_ID,
        creadoPorId: USUARIO_ID,
        rutaAlmacen: 'polizas/abc.pdf',
      }),
    );
  });

  it('404 al adjuntar documento a una póliza inexistente sin escribir archivo', async () => {
    const { polizas, almacen } = crearDobles();
    polizas.buscarPorId.mockResolvedValue(null);
    const useCase = new AdjuntarDocumentoPolizaUseCase(
      polizas as unknown as PolizasRepositoryPort,
      almacen,
    );

    await expect(
      useCase.ejecutar({
        polizaId: POLIZA_ID,
        usuarioId: USUARIO_ID,
        nombreOriginal: 'endoso.pdf',
        contenido: Buffer.from('%PDF-1.4'),
      }),
    ).rejects.toThrow(NoEncontradoError);
    expect(almacen.guardar).not.toHaveBeenCalled();
  });

  it('limpia el archivo guardado si falla la persistencia en BD', async () => {
    const { polizas, almacen } = crearDobles();
    polizas.crearDocumento.mockRejectedValue(new Error('DB down'));
    const useCase = new AdjuntarDocumentoPolizaUseCase(
      polizas as unknown as PolizasRepositoryPort,
      almacen,
    );

    await expect(
      useCase.ejecutar({
        polizaId: POLIZA_ID,
        usuarioId: USUARIO_ID,
        nombreOriginal: 'endoso.pdf',
        contenido: Buffer.from('%PDF-1.4'),
      }),
    ).rejects.toThrow('DB down');
    expect(almacen.eliminar).toHaveBeenCalledWith('polizas/abc.pdf');
  });

  it('CLIENTE lista solo documentos de sus propias pólizas (RN-07; ajena → 404)', async () => {
    const { polizas } = crearDobles();
    polizas.buscarPorId.mockResolvedValue(null);
    const useCase = new ListarDocumentosPolizaUseCase(polizas as unknown as PolizasRepositoryPort);

    await expect(useCase.ejecutar(POLIZA_ID, { clienteId: CLIENTE_ID })).rejects.toThrow(
      NoEncontradoError,
    );
    expect(polizas.buscarPorId).toHaveBeenCalledWith(POLIZA_ID, { clienteId: CLIENTE_ID });
  });

  it('CLIENTE sin clienteId recibe 403 al listar o descargar', async () => {
    const { polizas, almacen } = crearDobles();
    const listar = new ListarDocumentosPolizaUseCase(polizas as unknown as PolizasRepositoryPort);
    const descargar = new DescargarDocumentoPolizaUseCase(
      polizas as unknown as PolizasRepositoryPort,
      almacen,
    );

    await expect(listar.ejecutar(POLIZA_ID, { clienteId: null })).rejects.toThrow(ProhibidoError);
    await expect(descargar.ejecutar(POLIZA_ID, DOC_ID, { clienteId: null })).rejects.toThrow(
      ProhibidoError,
    );
  });

  it('descarga el buffer de un documento activo', async () => {
    const { polizas, almacen } = crearDobles();
    const useCase = new DescargarDocumentoPolizaUseCase(
      polizas as unknown as PolizasRepositoryPort,
      almacen,
    );

    const res = await useCase.ejecutar(POLIZA_ID, DOC_ID);

    expect(res.nombreOriginal).toBe('endoso.pdf');
    expect(res.tipoMime).toBe('application/pdf');
    expect(res.contenido.toString()).toBe('%PDF-1.4');
  });

  it('desactiva un documento sin borrarlo (RN-09)', async () => {
    const { polizas } = crearDobles();
    const useCase = new DesactivarDocumentoPolizaUseCase(
      polizas as unknown as PolizasRepositoryPort,
    );

    const res = await useCase.ejecutar(POLIZA_ID, DOC_ID);

    expect(res.activo).toBe(false);
    expect(polizas.desactivarDocumento).toHaveBeenCalledWith(POLIZA_ID, DOC_ID);
  });
});
