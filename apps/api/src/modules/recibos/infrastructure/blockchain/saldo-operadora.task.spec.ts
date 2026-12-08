import { parseEther } from 'viem';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { AvisosPersonalPort } from '../../../notificaciones/application/ports/avisos-personal.port';
import type { RegistroTareasPort } from '../../../sistema/application/ports/registro-tareas.port';
import type { SaldoOperadoraPort } from '../../application/ports/saldo-operadora.port';
import { SaldoOperadoraTask } from './saldo-operadora.task';

const DIRECCION = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

function crear(getBalance: jest.Mock, umbralPol = '0.5') {
  const saldos = { guardar: jest.fn(), leer: jest.fn() };
  const logger = { setContext: jest.fn(), warn: jest.fn(), info: jest.fn(), error: jest.fn() };
  const gauge = { set: jest.fn() };
  const registro = { registrar: jest.fn().mockResolvedValue(undefined) };
  const avisos = { notificar: jest.fn().mockResolvedValue(1) };
  const clock: ClockPort = { ahora: () => new Date('2026-10-24T15:00:00.000Z') };
  const tarea = new SaldoOperadoraTask(
    { getBalance } as never,
    { account: { address: DIRECCION } } as never,
    saldos as unknown as SaldoOperadoraPort,
    { operadoraSaldoPol: gauge } as never,
    clock,
    registro as unknown as RegistroTareasPort,
    avisos as unknown as AvisosPersonalPort,
    logger as never,
    umbralPol,
  );
  return { tarea, saldos, logger, gauge, registro, avisos };
}

describe('SaldoOperadoraTask (HU-42, D17)', () => {
  it('bajo el umbral guarda bajoUmbral: true, publica la métrica y registra un warn', async () => {
    const getBalance = jest.fn().mockResolvedValue(parseEther('0.4'));
    const { tarea, saldos, logger, gauge, registro } = crear(getBalance);

    await tarea.actualizar();

    expect(getBalance).toHaveBeenCalledWith({ address: DIRECCION });
    expect(saldos.guardar).toHaveBeenCalledWith({
      wei: '400000000000000000',
      pol: '0.4',
      umbralPol: '0.5',
      bajoUmbral: true,
      actualizadoEn: '2026-10-24T15:00:00.000Z',
    });
    expect(gauge.set).toHaveBeenCalledWith(0.4);
    expect(logger.warn).toHaveBeenCalledWith(
      { evento: 'saldo-operadora-bajo', pol: '0.4', umbralPol: '0.5' },
      expect.any(String),
    );
    expect(registro.registrar).toHaveBeenCalledWith(
      'saldo-operadora',
      expect.objectContaining({ estado: 'OK' }),
    );
  });

  it('bajo el umbral avisa a los ADMIN (HU-79)', async () => {
    const { tarea, avisos } = crear(jest.fn().mockResolvedValue(parseEther('0.4')));

    await tarea.actualizar();

    expect(avisos.notificar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'saldo-bajo', clave: 'operadora' }),
    );
  });

  it('sobre el umbral guarda bajoUmbral: false y no avisa', async () => {
    const { tarea, saldos, logger, avisos } = crear(jest.fn().mockResolvedValue(parseEther('0.6')));

    await tarea.actualizar();

    expect(saldos.guardar).toHaveBeenCalledWith(
      expect.objectContaining({ pol: '0.6', bajoUmbral: false }),
    );
    expect(logger.warn).not.toHaveBeenCalled();
    expect(avisos.notificar).not.toHaveBeenCalled();
  });

  it('el umbral es configurable: con 1000 POL, 0.6 queda por debajo', async () => {
    const { tarea, saldos } = crear(jest.fn().mockResolvedValue(parseEther('0.6')), '1000');

    await tarea.actualizar();

    expect(saldos.guardar).toHaveBeenCalledWith(expect.objectContaining({ bajoUmbral: true }));
  });

  it('con el RPC caído no escribe, registra un warn y no lanza (conserva el último valor)', async () => {
    const { tarea, saldos, logger, registro, avisos } = crear(
      jest.fn().mockRejectedValue(new Error('RPC caído')),
    );

    await expect(tarea.actualizar()).resolves.toBeUndefined();
    expect(saldos.guardar).not.toHaveBeenCalled();
    expect(registro.registrar).toHaveBeenCalledWith('saldo-operadora', {
      estado: 'ERROR',
      detalle: 'RPC caído',
      duracionMs: null,
    });
    expect(avisos.notificar).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ evento: 'saldo-operadora-sin-lectura' }),
      expect.any(String),
    );
  });
});
