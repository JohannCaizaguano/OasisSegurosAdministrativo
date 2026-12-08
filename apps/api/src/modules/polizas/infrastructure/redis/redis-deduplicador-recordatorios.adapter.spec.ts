import type Redis from 'ioredis';

import { RedisDeduplicadorRecordatoriosAdapter } from './redis-deduplicador-recordatorios.adapter';

function crear(set: jest.Mock) {
  return new RedisDeduplicadorRecordatoriosAdapter({ set } as unknown as Redis);
}

describe('RedisDeduplicadorRecordatoriosAdapter (HU-40)', () => {
  it('reserva la clave solo cuando Redis la acepta con NX', async () => {
    const set = jest.fn().mockResolvedValue('OK');

    await expect(crear(set).reservar('recordatorio:cuota:1', 3_600)).resolves.toBe(true);
    expect(set).toHaveBeenCalledWith('recordatorio:cuota:1', '1', 'EX', 3_600, 'NX');
  });

  it('no reserva si la clave ya existía', async () => {
    const set = jest.fn().mockResolvedValue(null);

    await expect(crear(set).reservar('recordatorio:cuota:1', 3_600)).resolves.toBe(false);
  });

  it('si Redis se cuelga, la reserva se corta a los 2 s en vez de bloquear el recordatorio (C-1)', async () => {
    jest.useFakeTimers();
    try {
      const set = jest.fn(() => new Promise<never>(() => undefined));
      const operacion = crear(set).reservar('recordatorio:cuota:1', 3_600);

      const expectativa = expect(operacion).rejects.toThrow('Redis no respondió en 2000 ms');
      jest.advanceTimersByTime(2_000);
      await expectativa;
    } finally {
      jest.useRealTimers();
    }
  });
});
