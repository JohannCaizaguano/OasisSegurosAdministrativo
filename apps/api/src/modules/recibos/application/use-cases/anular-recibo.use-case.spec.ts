import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { Recibo, type PropsRecibo } from '../../domain/recibo';
import type { ColaAnclajePort } from '../ports/cola-anclaje.port';
import type { HasherRecibosPort } from '../ports/hasher-recibos.port';
import type { RecibosRepositoryPort } from '../ports/recibos.repository.port';
import { AnularReciboUseCase } from './anular-recibo.use-case';

const RECIBO_ID = '11111111-1111-1111-1111-111111111111';
const PAGO_ID = '22222222-2222-2222-2222-222222222222';
const ADMIN = '33333333-3333-3333-3333-333333333333';
const AHORA = new Date('2026-12-02T15:00:00.000Z');
const MOTIVO = 'Pago registrado por duplicado';
const MOTIVO_HASH = `0x${'66'.repeat(32)}`;
const reloj: ClockPort = { ahora: () => AHORA };

function recibo(cambios: Partial<PropsRecibo> = {}): Recibo {
  return Recibo.reconstituir({
    id: RECIBO_ID,
    codigo: 'RC-ABC123ABC123',
    pagoId: PAGO_ID,
    idOnchain: `0x${'11'.repeat(32)}`,
    hashRecibo: `0x${'22'.repeat(32)}`,
    sal: `0x${'33'.repeat(32)}`,
    payloadCanonico: '{"codigo":"RC-ABC123ABC123"}',
    estado: 'ANCLADO',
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
    ...cambios,
  });
}

function crear(encontrado: Recibo | null, falloCola?: Error) {
  const guardarAnulacion = jest.fn(async () =>
    recibo({ estado: 'ANULADO', motivoAnulacion: MOTIVO, motivoHash: MOTIVO_HASH }),
  );
  const repo = {
    buscarPorId: jest.fn().mockResolvedValue(encontrado),
    anular: guardarAnulacion,
  } as unknown as RecibosRepositoryPort;
  const encolarAnulacion = falloCola
    ? jest.fn().mockRejectedValue(falloCola)
    : jest.fn().mockResolvedValue(undefined);
  const cola = { encolarAnulacion } as unknown as ColaAnclajePort;
  const hasher = {
    hashRecibo: jest.fn(),
    hashTexto: jest.fn(() => MOTIVO_HASH),
  } as unknown as HasherRecibosPort;
  const registro = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const caso = new AnularReciboUseCase(repo, cola, hasher, reloj, registro);
  return { caso, guardarAnulacion, encolarAnulacion, hasher, registro };
}

describe('AnularReciboUseCase (HU-27, D17 y D18)', () => {
  const datos = { motivo: MOTIVO, anuladoPorId: ADMIN };

  it('anula el recibo anclado con su motivo, su hash y su autor', async () => {
    const { caso, guardarAnulacion, hasher } = crear(recibo());

    const anulado = await caso.ejecutar(RECIBO_ID, datos);

    expect(hasher.hashTexto).toHaveBeenCalledWith(MOTIVO);
    expect(guardarAnulacion).toHaveBeenCalledWith({
      reciboId: RECIBO_ID,
      pagoId: PAGO_ID,
      motivo: MOTIVO,
      motivoHash: MOTIVO_HASH,
      anuladoPorId: ADMIN,
      anuladoEn: AHORA,
    });
    expect(anulado.estado).toBe('ANULADO');
  });

  it('encola la anulación después de guardar y con el motivoHash (D18)', async () => {
    const { caso, guardarAnulacion, encolarAnulacion } = crear(recibo());

    await caso.ejecutar(RECIBO_ID, datos);

    expect(guardarAnulacion).toHaveBeenCalledTimes(1);
    expect(encolarAnulacion).toHaveBeenCalledWith(RECIBO_ID, MOTIVO_HASH);
    expect(guardarAnulacion.mock.invocationCallOrder[0]).toBeLessThan(
      encolarAnulacion.mock.invocationCallOrder[0],
    );
  });

  it('si la cola falla tras el commit, responde igual y deja un warn para el barrido', async () => {
    const { caso, registro } = crear(recibo(), new Error('redis caído'));

    const anulado = await caso.ejecutar(RECIBO_ID, datos);

    expect(anulado.estado).toBe('ANULADO');
    expect(registro.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reciboId: RECIBO_ID }),
      expect.any(String),
    );
  });

  it('un recibo PENDIENTE_ANCLAJE responde 422 RECIBO_NO_ANCLADO y no encola', async () => {
    const { caso, guardarAnulacion, encolarAnulacion } = crear(
      recibo({ estado: 'PENDIENTE_ANCLAJE', txHash: null, ancladoEn: null }),
    );

    await expect(caso.ejecutar(RECIBO_ID, datos)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'RECIBO_NO_ANCLADO' },
    });
    expect(guardarAnulacion).not.toHaveBeenCalled();
    expect(encolarAnulacion).not.toHaveBeenCalled();
  });

  it('un recibo ya anulado no se vuelve a anular', async () => {
    const { caso, guardarAnulacion } = crear(recibo({ estado: 'ANULADO' }));

    await expect(caso.ejecutar(RECIBO_ID, datos)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'RECIBO_YA_ANULADO' },
    });
    expect(guardarAnulacion).not.toHaveBeenCalled();
  });

  it('un recibo anonimizado es 404 (D13)', async () => {
    const { caso } = crear(recibo({ anonimizadoEn: '2026-12-02T00:00:00.000Z' }));

    await expect(caso.ejecutar(RECIBO_ID, datos)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });

  it('un recibo inexistente es 404', async () => {
    const { caso } = crear(null);

    await expect(caso.ejecutar(RECIBO_ID, datos)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });
});
