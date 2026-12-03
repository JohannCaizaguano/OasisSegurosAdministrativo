import { cuotaVencidaDe, proximaCuotaDe, type CuotaConEstado } from './avance-poliza';

/** D25: cuota 1 pagada, cuota 2 vencida, cuota 3 por vencer. */
const CUOTAS: CuotaConEstado[] = [
  {
    numero: 1,
    valor: '172.80',
    valorPagado: '172.80',
    fechaVencimiento: '2026-10-01',
    estado: 'PAGADA',
  },
  {
    numero: 2,
    valor: '172.80',
    valorPagado: '52.80',
    fechaVencimiento: '2026-11-01',
    estado: 'VENCIDA',
  },
  {
    numero: 3,
    valor: '172.80',
    valorPagado: '0.00',
    fechaVencimiento: '2026-12-15',
    estado: 'PENDIENTE',
  },
];

const HOY = '2026-12-02';

describe('avance de la póliza en el portal (D25)', () => {
  it('devuelve la cuota vencida y la próxima de una póliza con una cuota pagada', () => {
    expect(cuotaVencidaDe(CUOTAS, HOY)).toEqual({
      numero: 2,
      pendiente: '120.00',
      fechaVencimiento: '2026-11-01',
    });
    expect(proximaCuotaDe(CUOTAS, HOY)).toEqual({
      numero: 3,
      valor: '172.80',
      fechaVencimiento: '2026-12-15',
    });
  });

  it('una póliza pagada del todo devuelve null en las dos', () => {
    const pagadas = CUOTAS.map((cuota) => ({
      ...cuota,
      valorPagado: cuota.valor,
      estado: 'PAGADA' as const,
    }));

    expect(cuotaVencidaDe(pagadas, HOY)).toBeNull();
    expect(proximaCuotaDe(pagadas, HOY)).toBeNull();
  });

  it('una cuota que ya venció pero sigue PENDIENTE (cron sin correr) también es la vencida', () => {
    const sinCron = [{ ...CUOTAS[2], fechaVencimiento: '2026-11-20' }];

    expect(cuotaVencidaDe(sinCron, HOY)?.numero).toBe(3);
    expect(proximaCuotaDe(sinCron, HOY)).toBeNull();
  });

  it('la próxima se elige por fecha y número, no por el orden del arreglo', () => {
    const desordenadas = [CUOTAS[2], CUOTAS[0], CUOTAS[1]];

    expect(proximaCuotaDe(desordenadas, HOY)?.numero).toBe(3);
    expect(cuotaVencidaDe(desordenadas, HOY)?.numero).toBe(2);
  });

  it('una póliza sin cuotas no tiene avance', () => {
    expect(proximaCuotaDe([], HOY)).toBeNull();
    expect(cuotaVencidaDe([], HOY)).toBeNull();
  });
});
