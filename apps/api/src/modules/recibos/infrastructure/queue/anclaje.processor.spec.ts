import type { Job } from 'bullmq';

import type { AvisosPersonalPort } from '../../../notificaciones/application/ports/avisos-personal.port';
import type { ConfiguracionCadenaPort } from '../../application/ports/configuracion-cadena.port';
import type { RecibosRepositoryPort } from '../../application/ports/recibos.repository.port';
import type { AnclarReciboUseCase } from '../../application/use-cases/anclar-recibo.use-case';
import type { AnularReciboEnCadenaUseCase } from '../../application/use-cases/anular-recibo-en-cadena.use-case';
import { Recibo } from '../../domain/recibo';
import { AnclajeProcessor } from './anclaje.processor';

const RECIBO_ID = '11111111-1111-4111-8111-111111111111';
const CADENA: ConfiguracionCadenaPort = {
  chainId: 31337,
  maxFeePerGasGwei: 30,
  explorerBaseUrl: 'http://localhost:8545',
  obtenerContractAddress: () => `0x${'4'.repeat(40)}`,
  contractAddressSiExiste: () => `0x${'4'.repeat(40)}`,
};

function recibo(parcial: { estado?: 'PENDIENTE_ANCLAJE' | 'ANULADO' } = {}): Recibo {
  return Recibo.reconstituir({
    id: RECIBO_ID,
    codigo: 'RC-0123456789AB',
    pagoId: '22222222-2222-4222-8222-222222222222',
    idOnchain: `0x${'1'.repeat(64)}`,
    hashRecibo: `0x${'2'.repeat(64)}`,
    sal: 'sal',
    payloadCanonico: '{}',
    chainId: 31337,
    contractAddress: `0x${'3'.repeat(40)}`,
    creadoEn: '2026-12-01T12:00:00.000Z',
    estado: parcial.estado ?? 'PENDIENTE_ANCLAJE',
    txHash: null,
    blockNumber: null,
    gasUsed: null,
    effectiveGasPrice: null,
    intentos: 4,
    ultimoError: 'RPC caído',
    enviadoEn: null,
    ancladoEn: null,
  });
}

function crear(anclar: jest.Mock, recibos: RecibosRepositoryPort) {
  const avisos = { notificar: jest.fn().mockResolvedValue(2) };
  const metrics = {
    recibosAnclajeErroresTotal: { inc: jest.fn() },
    recibosAncladosTotal: { inc: jest.fn() },
    reciboAnclajeLatencia: { observe: jest.fn() },
  };
  const logger = { setContext: jest.fn(), warn: jest.fn(), info: jest.fn(), error: jest.fn() };
  const processor = new AnclajeProcessor(
    { ejecutar: anclar } as unknown as AnclarReciboUseCase,
    { ejecutar: jest.fn() } as unknown as AnularReciboEnCadenaUseCase,
    recibos,
    CADENA,
    metrics as never,
    avisos as unknown as AvisosPersonalPort,
    logger as never,
  );
  return { processor, avisos };
}

function trabajo(attemptsMade: number, attempts = 5): Job {
  return {
    name: 'anclar-recibo',
    data: { reciboId: RECIBO_ID },
    attemptsMade,
    opts: { attempts },
  } as unknown as Job;
}

describe('AnclajeProcessor (HU-79)', () => {
  it('avisa a los ADMIN cuando el anclaje se agota y queda FALLIDO', async () => {
    const recibos: RecibosRepositoryPort = {
      buscarPorId: jest.fn().mockResolvedValue(recibo()),
      guardar: jest.fn().mockResolvedValue(recibo()),
    } as unknown as RecibosRepositoryPort;
    const { processor, avisos } = crear(
      jest.fn().mockRejectedValue(new Error('RPC caído')),
      recibos,
    );

    await expect(processor.process(trabajo(4))).rejects.toThrow('RPC caído');

    expect(recibos.guardar).toHaveBeenCalled();
    expect(avisos.notificar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'recibo-fallido',
        clave: RECIBO_ID,
        enlace: `/recibos/${RECIBO_ID}`,
      }),
    );
  });

  it('no avisa en un reintento intermedio', async () => {
    const recibos = {
      buscarPorId: jest.fn(),
      guardar: jest.fn(),
    } as unknown as RecibosRepositoryPort;
    const { processor, avisos } = crear(jest.fn().mockRejectedValue(new Error('RPC')), recibos);

    await expect(processor.process(trabajo(1))).rejects.toThrow('RPC');

    expect(avisos.notificar).not.toHaveBeenCalled();
  });

  it('no avisa si el recibo ya estaba anulado', async () => {
    const recibos = {
      buscarPorId: jest.fn().mockResolvedValue(recibo({ estado: 'ANULADO' })),
      guardar: jest.fn(),
    } as unknown as RecibosRepositoryPort;
    const { processor, avisos } = crear(jest.fn().mockRejectedValue(new Error('RPC')), recibos);

    await expect(processor.process(trabajo(4))).rejects.toThrow('RPC');

    expect(avisos.notificar).not.toHaveBeenCalled();
  });
});
