import type { IndicadoresCliente, PagoCliente } from '@oasis/shared';
import { describe, expect, it } from 'vitest';

import {
  agruparPorMes,
  avanceDe,
  centavosDe,
  diasHasta,
  pagadoEnElAnio,
  proximaCuotaDe,
  proximoVencimientoDe,
  urgenteDe,
  type PolizaCliente,
} from './portal-cliente';

function cuota(
  numero: number,
  fecha: string,
  estado: 'PENDIENTE' | 'PARCIAL' | 'PAGADA' | 'VENCIDA',
  pendiente = '100.00',
) {
  return { numero, fechaVencimiento: fecha, valor: '100.00', pendiente, estado };
}

function poliza(extra: Partial<PolizaCliente> = {}): PolizaCliente {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    numero: 'POL-0001',
    ramo: 'Vida',
    ramoCodigo: 'VIDA',
    aseguradora: 'Pacífico',
    estado: 'VIGENTE',
    enMora: false,
    fechaInicio: '2026-01-01',
    fechaFin: '2027-01-01',
    primaTotal: '300.00',
    pagado: '100.00',
    cuotas: [cuota(1, '2026-02-01', 'PAGADA', '0.00'), cuota(2, '2026-12-15', 'PENDIENTE')],
    ...extra,
  };
}

const REGISTRADO = {
  id: 'a',
  polizaId: '11111111-1111-4111-8111-111111111111',
  numeroPoliza: 'POL-0001',
  monto: '50.00',
  estado: 'REGISTRADO',
} as PagoCliente;

describe('centavosDe', () => {
  it('convierte decimales en centavos enteros sin deriva', () => {
    expect(centavosDe('120.50')).toBe(12050);
    expect(centavosDe('0.29')).toBe(29);
  });
});

describe('avanceDe', () => {
  it('es la proporción pagada de la prima, acotada a 0–100', () => {
    expect(avanceDe(poliza())).toBe(33);
    expect(avanceDe(poliza({ pagado: '0.00' }))).toBe(0);
    expect(avanceDe(poliza({ pagado: '999.00' }))).toBe(100);
    expect(avanceDe(poliza({ primaTotal: '0.00' }))).toBe(0);
  });
});

describe('proximaCuotaDe', () => {
  it('es la primera cuota sin pagar por fecha, y ninguna si la póliza no está vigente', () => {
    expect(proximaCuotaDe(poliza())?.numero).toBe(2);
    expect(proximaCuotaDe(poliza({ estado: 'CANCELADA' }))).toBeNull();
    expect(
      proximaCuotaDe(poliza({ cuotas: [cuota(1, '2026-02-01', 'PAGADA', '0.00')] })),
    ).toBeNull();
  });
});

describe('urgenteDe', () => {
  it('la cuota vencida manda sobre un pago en validación', () => {
    const enMora = poliza({
      enMora: true,
      cuotas: [
        cuota(1, '2026-10-01', 'VENCIDA', '80.00'),
        cuota(2, '2026-11-01', 'VENCIDA', '20.00'),
      ],
    });
    const urgente = urgenteDe([enMora], [REGISTRADO]);
    expect(urgente).toMatchObject({ tipo: 'VENCIDA', cuotas: 2, centavos: 10000 });
  });

  it('sin mora, el pago por validar manda sobre la próxima cuota', () => {
    expect(urgenteDe([poliza()], [REGISTRADO])).toMatchObject({ tipo: 'EN_VALIDACION' });
  });

  it('sin pagos en curso, anuncia la próxima cuota más cercana de todas las pólizas', () => {
    const otra = poliza({
      id: '22222222-2222-4222-8222-222222222222',
      numero: 'POL-0002',
      cuotas: [cuota(1, '2026-12-05', 'PARCIAL', '40.00')],
    });
    const urgente = urgenteDe([poliza(), otra], []);
    expect(urgente).toMatchObject({ tipo: 'PROXIMA' });
    expect(urgente.tipo === 'PROXIMA' && urgente.poliza.numero).toBe('POL-0002');
  });

  it('sin nada pendiente está al día', () => {
    expect(urgenteDe([poliza({ cuotas: [] })], [])).toEqual({ tipo: 'AL_DIA' });
  });
});

describe('pagadoEnElAnio', () => {
  it('suma los meses del año del mes más reciente', () => {
    const meses = [
      { mes: '2025-12', monto: '10.00', pagos: 1 },
      { mes: '2026-01', monto: '20.10', pagos: 1 },
      { mes: '2026-02', monto: '0.20', pagos: 1 },
    ] as IndicadoresCliente['pagosPorMes'];
    expect(pagadoEnElAnio(meses)).toEqual({ anio: '2026', centavos: 2030, pagos: 2 });
  });
});

describe('diasHasta', () => {
  it('cuenta días civiles: positivo si falta, negativo si ya pasó, cruzando meses y años', () => {
    expect(diasHasta('2026-12-01', '2026-11-30')).toBe(1);
    expect(diasHasta('2026-11-01', '2026-11-30')).toBe(-29);
    expect(diasHasta('2027-01-01', '2026-12-31')).toBe(1);
    expect(diasHasta('2026-11-30', '2026-11-30')).toBe(0);
  });
});

describe('proximoVencimientoDe', () => {
  it('es la cuota sin pagar más cercana desde hoy entre las pólizas vigentes', () => {
    const otra = poliza({
      id: '22222222-2222-4222-8222-222222222222',
      numero: 'POL-0002',
      cuotas: [cuota(1, '2026-11-01', 'VENCIDA'), cuota(2, '2026-12-05', 'PENDIENTE')],
    });
    const proximo = proximoVencimientoDe([poliza(), otra], '2026-11-30');
    expect(proximo?.poliza.numero).toBe('POL-0002');
    expect(proximo?.cuota.numero).toBe(2);
  });

  it('ignora las pólizas no vigentes y devuelve null si nada vence desde hoy', () => {
    expect(proximoVencimientoDe([poliza({ estado: 'CANCELADA' })], '2026-11-30')).toBeNull();
    expect(proximoVencimientoDe([poliza()], '2026-12-16')).toBeNull();
  });
});

describe('agruparPorMes', () => {
  it('agrupa los pagos por el mes de su fecha, en el orden recibido y con el mes en texto', () => {
    const pago = (id: string, fechaPago: string) => ({ ...REGISTRADO, id, fechaPago });
    const grupos = agruparPorMes([
      pago('a', '2026-11-20'),
      pago('b', '2026-11-01'),
      pago('c', '2026-09-30'),
    ]);
    expect(grupos.map(({ mes, titulo }) => [mes, titulo])).toEqual([
      ['2026-11', 'Noviembre 2026'],
      ['2026-09', 'Septiembre 2026'],
    ]);
    expect(grupos[0].pagos.map(({ id }) => id)).toEqual(['a', 'b']);
  });
});
