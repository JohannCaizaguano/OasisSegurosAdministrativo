import type { Queue } from 'bullmq';

import { BullMqColaAnclajeAdapter } from './bullmq-cola-anclaje.adapter';

const RECIBO_ID = '11111111-1111-1111-1111-111111111111';
const MOTIVO_HASH = `0x${'44'.repeat(32)}`;

describe('BullMqColaAnclajeAdapter', () => {
  it('ningún jobId lleva «:», que BullMQ 6 rechaza en los ids propios', async () => {
    const cola = { add: jest.fn().mockResolvedValue({}) };
    const adaptador = new BullMqColaAnclajeAdapter(cola as unknown as Queue);

    await adaptador.encolarAnclaje(RECIBO_ID);
    await adaptador.encolarAnulacion(RECIBO_ID, MOTIVO_HASH);

    const ids = cola.add.mock.calls.map(([, , opciones]) => (opciones as { jobId: string }).jobId);
    expect(ids).toEqual([RECIBO_ID, `anular-${RECIBO_ID}`]);
    for (const id of ids) expect(id).not.toContain(':');
  });

  it('el job de anulación viaja con el motivoHash guardado (D18)', async () => {
    const cola = { add: jest.fn().mockResolvedValue({}) };
    const adaptador = new BullMqColaAnclajeAdapter(cola as unknown as Queue);

    await adaptador.encolarAnulacion(RECIBO_ID, MOTIVO_HASH);

    const [, datos] = cola.add.mock.calls[0] as [string, { reciboId: string; motivoHash: string }];
    expect(datos).toEqual({ reciboId: RECIBO_ID, motivoHash: MOTIVO_HASH });
  });

  describe('reencolarAnulacionPerdida', () => {
    function colaConJob(estado: string | null) {
      const remove = jest.fn().mockResolvedValue(undefined);
      const job = estado ? { getState: jest.fn().mockResolvedValue(estado), remove } : undefined;
      const cola = {
        add: jest.fn().mockResolvedValue({}),
        getJob: jest.fn().mockResolvedValue(job),
      };
      return { cola, remove, adaptador: new BullMqColaAnclajeAdapter(cola as unknown as Queue) };
    }

    it('encola si el job no existe', async () => {
      const { cola, adaptador } = colaConJob(null);
      await adaptador.reencolarAnulacionPerdida(RECIBO_ID, MOTIVO_HASH);
      expect(cola.add).toHaveBeenCalledTimes(1);
    });

    it('quita el job fallido y lo encola de nuevo', async () => {
      const { cola, remove, adaptador } = colaConJob('failed');
      await adaptador.reencolarAnulacionPerdida(RECIBO_ID, MOTIVO_HASH);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(cola.add).toHaveBeenCalledTimes(1);
    });

    it.each(['completed', 'active', 'waiting', 'delayed'])('respeta un job %s', async (estado) => {
      const { cola, adaptador } = colaConJob(estado);
      await adaptador.reencolarAnulacionPerdida(RECIBO_ID, MOTIVO_HASH);
      expect(cola.add).not.toHaveBeenCalled();
    });
  });
});
