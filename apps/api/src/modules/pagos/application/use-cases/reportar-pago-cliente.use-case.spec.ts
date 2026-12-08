import type { AlmacenArchivosPort } from '../../../../shared-kernel/almacen-archivos.port';
import {
  ConflictoError,
  NoEncontradoError,
  ReglaNegocioError,
} from '../../../../shared-kernel/domain-error';
import { Pago } from '../../domain/pago';
import type { PagosRepositoryPort } from '../ports/pagos.repository.port';
import {
  DescargarComprobantePagoUseCase,
  ReportarPagoClienteUseCase,
} from './reportar-pago-cliente.use-case';

function crearRepoMock(): jest.Mocked<PagosRepositoryPort> {
  return {
    crear: jest.fn(),
    actualizar: jest.fn(),
    listar: jest.fn(),
    buscarPorId: jest.fn(),
    buscarDetalle: jest.fn(),
    validarYCrearRecibo: jest.fn(),
    rechazar: jest.fn(),
    buscarMetodoPago: jest.fn(),
    listarMetodosPago: jest.fn(),
    buscarMetodoPagoPorId: jest.fn(),
    buscarMetodoPagoPorCodigoONombre: jest.fn(),
    crearMetodoPago: jest.fn(),
    actualizarMetodoPago: jest.fn(),
    vigenciaPoliza: jest.fn(),
    saldoPoliza: jest.fn(),
    polizaPerteneceACliente: jest.fn(),
  };
}

function crearAlmacenMock(): jest.Mocked<AlmacenArchivosPort> {
  return {
    guardar: jest.fn(),
    leer: jest.fn(),
    eliminar: jest.fn(),
  };
}

const PAGO_BASE = Pago.reconstituir({
  id: '11111111-1111-4111-8111-111111111111',
  polizaId: '22222222-2222-4222-8222-222222222222',
  numeroPoliza: 'POL-2026-00001',
  monto: '120.00',
  fechaPago: '2026-12-05',
  metodoPagoId: '33333333-3333-4333-8333-333333333333',
  metodo: 'TRANSFERENCIA',
  referencia: 'TRF-900',
  comprobanteRuta: 'comprobantes/abc.pdf',
  comprobanteNombre: 'recibo.pdf',
  comprobanteMime: 'application/pdf',
  estado: 'REGISTRADO',
  registradoPorId: '55555555-5555-4555-8555-555555555555',
  validadoPorId: null,
  validadoEn: null,
  rechazadoPorId: null,
  rechazadoEn: null,
  motivoRechazo: null,
  nota: null,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
});

describe('ReportarPagoClienteUseCase y DescargarComprobantePagoUseCase (HU-17)', () => {
  const clock = { ahora: () => new Date('2026-12-07T15:00:00.000Z') };

  it('guarda comprobante y crea pago REGISTRADO si la póliza pertenece al cliente', async () => {
    const repo = crearRepoMock();
    const almacen = crearAlmacenMock();
    repo.polizaPerteneceACliente.mockResolvedValue(true);
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('500.00');
    repo.buscarMetodoPagoPorId.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      codigo: 'TRANSFERENCIA',
      nombre: 'Transferencia',
      activo: true,
      enUso: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    almacen.guardar.mockResolvedValue({
      rutaAlmacen: 'comprobantes/abc.pdf',
      tipoMime: 'application/pdf',
      tamanoBytes: 1024,
    });
    repo.crear.mockResolvedValue(PAGO_BASE);

    const caso = new ReportarPagoClienteUseCase(repo, almacen, clock);
    const pago = await caso.ejecutar({
      clienteId: '66666666-6666-4666-8666-666666666666',
      usuarioId: '55555555-5555-4555-8555-555555555555',
      datos: {
        polizaId: '22222222-2222-4222-8222-222222222222',
        monto: '120.00',
        fechaPago: '2026-12-05',
        metodoPagoId: '33333333-3333-4333-8333-333333333333',
        referencia: 'TRF-900',
      },
      archivo: {
        nombreOriginal: 'recibo.pdf',
        contenido: Buffer.from('%PDF-1.4\n'),
      },
    });

    expect(pago).toBe(PAGO_BASE);
    expect(almacen.guardar).toHaveBeenCalledWith(expect.any(Buffer), 'comprobantes');
    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        comprobanteRuta: 'comprobantes/abc.pdf',
        comprobanteNombre: 'recibo.pdf',
        comprobanteMime: 'application/pdf',
      }),
    );
  });

  it('responde 404 (RN-07) cuando la póliza no pertenece al cliente', async () => {
    const repo = crearRepoMock();
    const almacen = crearAlmacenMock();
    repo.polizaPerteneceACliente.mockResolvedValue(false);

    const caso = new ReportarPagoClienteUseCase(repo, almacen, clock);
    await expect(
      caso.ejecutar({
        clienteId: '66666666-6666-4666-8666-666666666666',
        usuarioId: '55555555-5555-4555-8555-555555555555',
        datos: {
          polizaId: '22222222-2222-4222-8222-222222222222',
          monto: '120.00',
          fechaPago: '2026-12-05',
          metodoPagoId: '33333333-3333-4333-8333-333333333333',
          referencia: 'TRF-900',
        },
        archivo: { nombreOriginal: 'recibo.pdf', contenido: Buffer.from('%PDF-1.4\n') },
      }),
    ).rejects.toBeInstanceOf(NoEncontradoError);
    expect(almacen.guardar).not.toHaveBeenCalled();
  });

  it('elimina el archivo guardado si falla la creación en base de datos', async () => {
    const repo = crearRepoMock();
    const almacen = crearAlmacenMock();
    repo.polizaPerteneceACliente.mockResolvedValue(true);
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('500.00');
    repo.buscarMetodoPagoPorId.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      codigo: 'TRANSFERENCIA',
      nombre: 'Transferencia',
      activo: true,
      enUso: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    almacen.guardar.mockResolvedValue({
      rutaAlmacen: 'comprobantes/orphan.pdf',
      tipoMime: 'application/pdf',
      tamanoBytes: 100,
    });
    repo.crear.mockRejectedValue(
      new ConflictoError('Referencia duplicada', {
        campo: 'referencia',
        motivo: 'REFERENCIA_DUPLICADA',
      }),
    );

    const caso = new ReportarPagoClienteUseCase(repo, almacen, clock);
    await expect(
      caso.ejecutar({
        clienteId: '66666666-6666-4666-8666-666666666666',
        usuarioId: '55555555-5555-4555-8555-555555555555',
        datos: {
          polizaId: '22222222-2222-4222-8222-222222222222',
          monto: '120.00',
          fechaPago: '2026-12-05',
          metodoPagoId: '33333333-3333-4333-8333-333333333333',
          referencia: 'TRF-DUP',
        },
        archivo: { nombreOriginal: 'recibo.pdf', contenido: Buffer.from('%PDF-1.4\n') },
      }),
    ).rejects.toBeInstanceOf(ConflictoError);
    expect(almacen.eliminar).toHaveBeenCalledWith('comprobantes/orphan.pdf');
  });

  it('rechaza con 422 si el monto supera el saldo (RN-02)', async () => {
    const repo = crearRepoMock();
    const almacen = crearAlmacenMock();
    repo.polizaPerteneceACliente.mockResolvedValue(true);
    repo.vigenciaPoliza.mockResolvedValue({ estado: 'VIGENTE', fechaFin: '2026-12-31' });
    repo.saldoPoliza.mockResolvedValue('50.00');

    const caso = new ReportarPagoClienteUseCase(repo, almacen, clock);
    await expect(
      caso.ejecutar({
        clienteId: '66666666-6666-4666-8666-666666666666',
        usuarioId: '55555555-5555-4555-8555-555555555555',
        datos: {
          polizaId: '22222222-2222-4222-8222-222222222222',
          monto: '120.00',
          fechaPago: '2026-12-05',
          metodoPagoId: '33333333-3333-4333-8333-333333333333',
          referencia: 'TRF-900',
        },
        archivo: { nombreOriginal: 'recibo.pdf', contenido: Buffer.from('%PDF-1.4\n') },
      }),
    ).rejects.toThrow(ReglaNegocioError);
  });

  it('descarga el comprobante respetando RN-07 para cliente', async () => {
    const repo = crearRepoMock();
    const almacen = crearAlmacenMock();
    repo.buscarPorId.mockResolvedValue(PAGO_BASE);
    almacen.leer.mockResolvedValue(Buffer.from('%PDF-1.4'));

    const caso = new DescargarComprobantePagoUseCase(repo, almacen);
    const resultado = await caso.ejecutar(PAGO_BASE.id, {
      clienteId: '66666666-6666-4666-8666-666666666666',
    });

    expect(repo.buscarPorId).toHaveBeenCalledWith(
      PAGO_BASE.id,
      '66666666-6666-4666-8666-666666666666',
    );
    expect(resultado.nombreOriginal).toBe('recibo.pdf');
    expect(resultado.tipoMime).toBe('application/pdf');
    expect(resultado.contenido.toString()).toBe('%PDF-1.4');
  });

  it('responde 404 al descargar si el pago no tiene comprobante', async () => {
    const repo = crearRepoMock();
    const almacen = crearAlmacenMock();
    repo.buscarPorId.mockResolvedValue(
      Pago.reconstituir({
        id: PAGO_BASE.id,
        polizaId: PAGO_BASE.polizaId,
        monto: PAGO_BASE.monto,
        fechaPago: PAGO_BASE.fechaPago,
        metodoPagoId: PAGO_BASE.metodoPagoId,
        metodo: PAGO_BASE.metodo,
        referencia: PAGO_BASE.referencia,
        estado: PAGO_BASE.estado,
        registradoPorId: PAGO_BASE.registradoPorId,
        validadoPorId: null,
        validadoEn: null,
        rechazadoPorId: null,
        rechazadoEn: null,
        motivoRechazo: null,
        nota: null,
        createdAt: PAGO_BASE.createdAt,
        updatedAt: PAGO_BASE.updatedAt,
      }),
    );

    const caso = new DescargarComprobantePagoUseCase(repo, almacen);
    await expect(caso.ejecutar(PAGO_BASE.id)).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
