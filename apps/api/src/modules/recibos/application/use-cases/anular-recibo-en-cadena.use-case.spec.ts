import { Recibo, type PropsRecibo } from '../../domain/recibo';
import type { ConfiguracionCadenaPort } from '../ports/configuracion-cadena.port';
import type { RecibosRepositoryPort } from '../ports/recibos.repository.port';
import type { EstadoEnCadena, RegistroRecibosPort } from '../ports/registro-recibos.port';
import { AnularReciboEnCadenaUseCase } from './anular-recibo-en-cadena.use-case';

const RECIBO_ID = '11111111-1111-1111-1111-111111111111';
const MOTIVO_HASH = `0x${'66'.repeat(32)}`;

const cadena: ConfiguracionCadenaPort = {
  chainId: 80002,
  maxFeePerGasGwei: 50,
  explorerBaseUrl: 'https://amoy.polygonscan.com',
  obtenerContractAddress: () => '0x0000000000000000000000000000000000000009',
  contractAddressSiExiste: () => '0x0000000000000000000000000000000000000009',
};

function recibo(cambios: Partial<PropsRecibo> = {}): Recibo {
  return Recibo.reconstituir({
    id: RECIBO_ID,
    codigo: 'RC-ABC123ABC123',
    pagoId: '22222222-2222-2222-2222-222222222222',
    idOnchain: `0x${'11'.repeat(32)}`,
    hashRecibo: `0x${'22'.repeat(32)}`,
    sal: `0x${'33'.repeat(32)}`,
    payloadCanonico: '{"codigo":"RC-ABC123ABC123"}',
    estado: 'ANULADO',
    txHash: `0x${'aa'.repeat(32)}`,
    blockNumber: '10',
    gasUsed: '1',
    effectiveGasPrice: '1',
    chainId: 80002,
    contractAddress: '0x0000000000000000000000000000000000000009',
    intentos: 1,
    ultimoError: null,
    creadoEn: '2026-12-01T12:00:00.000Z',
    enviadoEn: '2026-12-01T12:00:10.000Z',
    ancladoEn: '2026-12-01T12:00:20.000Z',
    motivoAnulacion: 'Pago duplicado',
    motivoHash: MOTIVO_HASH,
    anuladoPorId: 'u-1',
    anuladoEn: '2026-12-02T15:00:00.000Z',
    ...cambios,
  });
}

const REGISTRADO: EstadoEnCadena = {
  existe: true,
  hashRecibo: `0x${'22'.repeat(32)}`,
  registradoEn: 1,
  anulado: false,
};

function crear(encontrado: Recibo, enCadena: EstadoEnCadena = REGISTRADO) {
  const recibos = {
    buscarPorId: jest.fn().mockResolvedValue(encontrado),
  } as unknown as RecibosRepositoryPort;
  const anular = jest.fn().mockResolvedValue(`0x${'bb'.repeat(32)}`);
  const registro = {
    obtenerEnCadena: jest.fn().mockResolvedValue(enCadena),
    anular,
  } as unknown as RegistroRecibosPort;
  return { caso: new AnularReciboEnCadenaUseCase(recibos, registro, cadena), anular };
}

describe('AnularReciboEnCadenaUseCase (D18)', () => {
  it('usa el motivoHash guardado en el recibo, no un hash fijo', async () => {
    const { caso, anular } = crear(recibo());

    const resultado = await caso.ejecutar(RECIBO_ID);

    expect(resultado).toBe('ANULADO_EN_CADENA');
    expect(anular).toHaveBeenCalledWith(recibo().idOnchain, MOTIVO_HASH, {
      maxFeePerGasGwei: 50,
    });
  });

  it('es idempotente: no vuelve a anular lo que el contrato ya marcó', async () => {
    const { caso, anular } = crear(recibo(), { ...REGISTRADO, anulado: true });

    expect(await caso.ejecutar(RECIBO_ID)).toBe('SIN_CAMBIOS');
    expect(anular).not.toHaveBeenCalled();
  });

  it('sin el hash guardado falla en vez de inventar uno', async () => {
    const { caso, anular } = crear(recibo({ motivoHash: null }));

    await expect(caso.ejecutar(RECIBO_ID)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'MOTIVO_HASH_AUSENTE' },
    });
    expect(anular).not.toHaveBeenCalled();
  });
});
