import type { Cuota } from '@oasis/shared';
import { describe, expect, it } from 'vitest';

import { montoSugerido, proximaCuota, vistaPreviaAplicacion } from './vista-previa';

const HOY = '2026-10-25';

function cuota(numero: number, cambios: Partial<Cuota> = {}): Cuota {
  return {
    id: `c${numero}`,
    numero,
    valor: '120.00',
    valorPagado: '0.00',
    fechaVencimiento: `2026-1${numero}-01`,
    estado: 'PENDIENTE',
    aplicaciones: [],
    ...cambios,
  };
}

describe('vistaPreviaAplicacion (D24)', () => {
  it('$160 sobre $120 y $120: la cuota 1 queda Pagada y la 2 recibe $40,00', () => {
    const vista = vistaPreviaAplicacion([cuota(1), cuota(2)], '160.00', HOY);
    expect(vista).toMatchObject({
      tipo: 'aplicacion',
      frase: 'la cuota 1 queda Pagada y la cuota 2 recibe $40,00 (Pago parcial)',
      fraseCondicional: 'la cuota 1 quedaría Pagada y la cuota 2 recibiría $40,00 (Pago parcial)',
    });
  });

  it('una cuota vencida cubierta en parte sigue Vencida', () => {
    const vista = vistaPreviaAplicacion(
      [cuota(1, { fechaVencimiento: '2026-09-01', estado: 'VENCIDA' })],
      '20.00',
      HOY,
    );
    expect(vista).toMatchObject({ frase: 'la cuota 1 recibe $20,00 (sigue Vencida)' });
  });

  it('tres cuotas se enumeran con comas y la última con «y»', () => {
    const vista = vistaPreviaAplicacion([cuota(1), cuota(2), cuota(3)], '360.00', HOY);
    expect(vista).toMatchObject({
      frase: 'la cuota 1 queda Pagada, la cuota 2 queda Pagada y la cuota 3 queda Pagada',
    });
  });

  it('un monto mayor que lo pendiente devuelve el aviso de saldo con lo pendiente', () => {
    const vista = vistaPreviaAplicacion(
      [cuota(1, { valorPagado: '100.00', estado: 'PARCIAL' }), cuota(2)],
      '200.00',
      HOY,
    );
    expect(vista).toEqual({ tipo: 'supera-saldo', pendiente: '140.00' });
  });

  it('un monto vacío o no positivo no da vista previa', () => {
    expect(vistaPreviaAplicacion([cuota(1)], '', HOY)).toBeNull();
    expect(vistaPreviaAplicacion([cuota(1)], '0', HOY)).toBeNull();
    expect(vistaPreviaAplicacion([cuota(1)], 'abc', HOY)).toBeNull();
  });
});

describe('pasos de la vista previa (línea de tiempo del formulario)', () => {
  it('cada cuota tocada lleva su número, vencimiento, monto aplicado y estado resultante', () => {
    const vista = vistaPreviaAplicacion([cuota(1), cuota(2)], '160.00', HOY);
    expect(vista).toMatchObject({
      pasos: [
        { numero: 1, fechaVencimiento: '2026-11-01', monto: '120.00', estado: 'PAGADA' },
        { numero: 2, fechaVencimiento: '2026-12-01', monto: '40.00', estado: 'PARCIAL' },
      ],
    });
  });
});

describe('montoSugerido', () => {
  it('propone lo pendiente de la primera cuota por cubrir, en el orden de aplicación', () => {
    const cuotas = [
      cuota(1, { estado: 'PAGADA', valorPagado: '120.00' }),
      cuota(2, { valorPagado: '20.00', estado: 'PARCIAL' }),
      cuota(3),
    ];
    expect(montoSugerido(cuotas)).toBe('100.00');
  });

  it('una cuota vencida va antes que una pendiente de número menor con fecha posterior', () => {
    const cuotas = [cuota(1), cuota(2, { fechaVencimiento: '2026-09-01', estado: 'VENCIDA' })];
    expect(montoSugerido(cuotas)).toBe('120.00');
    expect(
      montoSugerido([
        cuota(1, { valor: '80.00' }),
        cuota(2, { fechaVencimiento: '2026-09-01', valor: '55.50' }),
      ]),
    ).toBe('55.50');
  });

  it('sin cuotas por cubrir no propone nada', () => {
    expect(montoSugerido([cuota(1, { estado: 'PAGADA', valorPagado: '120.00' })])).toBeNull();
    expect(montoSugerido([])).toBeNull();
  });
});

describe('proximaCuota', () => {
  it('devuelve la cuota que se cubriría con su vencimiento y su pendiente', () => {
    const cuotas = [
      cuota(1, { estado: 'PAGADA', valorPagado: '120.00' }),
      cuota(2, { valorPagado: '20.00', estado: 'PARCIAL', fechaVencimiento: '2026-12-01' }),
    ];
    expect(proximaCuota(cuotas)).toEqual({
      numero: 2,
      fechaVencimiento: '2026-12-01',
      pendiente: '100.00',
    });
    expect(proximaCuota([])).toBeNull();
  });
});
