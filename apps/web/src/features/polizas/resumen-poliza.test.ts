import { describe, expect, it } from 'vitest';

import { resumirPoliza } from './resumen-poliza';

describe('resumirPoliza', () => {
  it('suma lo pagado de las cuotas en centavos y calcula saldo y avance', () => {
    const resumen = resumirPoliza('240.00', [
      { valorPagado: '120.00', estado: 'PAGADA' },
      { valorPagado: '40.10', estado: 'PARCIAL' },
      { valorPagado: '0.00', estado: 'PENDIENTE' },
    ]);

    expect(resumen).toEqual({
      pagado: '160.10',
      saldo: '79.90',
      avance: 67,
      cuotasPagadas: 1,
      cuotasTotal: 3,
    });
  });

  it('con prima cero no divide por cero', () => {
    expect(resumirPoliza('0.00', []).avance).toBe(0);
  });

  it('el avance nunca pasa de 100 ni el saldo baja de cero', () => {
    const resumen = resumirPoliza('100.00', [{ valorPagado: '120.00', estado: 'PAGADA' }]);
    expect(resumen.avance).toBe(100);
    expect(resumen.saldo).toBe('0.00');
  });
});
