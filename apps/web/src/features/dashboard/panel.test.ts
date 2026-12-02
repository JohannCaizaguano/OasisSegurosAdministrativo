import { describe, expect, it } from 'vitest';

import type { Pago } from '@oasis/shared';

import {
  actividadReciente,
  alturaBarra,
  fechaLarga,
  haceTiempo,
  nombreMes,
  porcentaje,
  primerNombre,
  promedioMensual,
  saludoPorHora,
  variacion,
} from './panel';

describe('saludoPorHora', () => {
  it('usa la hora de Guayaquil (UTC-5), no la del navegador', () => {
    expect(saludoPorHora(new Date('2026-11-30T14:00:00Z'))).toBe('Buenos días');
    expect(saludoPorHora(new Date('2026-11-30T18:00:00Z'))).toBe('Buenas tardes');
    expect(saludoPorHora(new Date('2026-12-01T01:30:00Z'))).toBe('Buenas noches');
  });
});

describe('fechaLarga', () => {
  it('escribe día de la semana, día y mes en Guayaquil', () => {
    expect(fechaLarga(new Date('2026-11-30T18:00:00Z'))).toBe('lunes 30 de noviembre');
    expect(fechaLarga(new Date('2026-12-01T03:00:00Z'))).toBe('lunes 30 de noviembre');
  });
});

describe('primerNombre', () => {
  it('toma la primera palabra', () => {
    expect(primerNombre('  Verónica Salazar ')).toBe('Verónica');
    expect(primerNombre(undefined)).toBe('');
  });
});

describe('nombreMes', () => {
  it('traduce AAAA-MM', () => {
    expect(nombreMes('2026-11')).toBe('noviembre');
    expect(nombreMes('2026-01', true)).toBe('E');
  });
});

describe('porcentaje', () => {
  it('redondea y acota entre 0 y 100', () => {
    expect(porcentaje('70.00', '100.00')).toBe(70);
    expect(porcentaje('150', '100')).toBe(100);
    expect(porcentaje('10', '0')).toBe(0);
  });
});

describe('variacion', () => {
  it('compara en centavos con el mes anterior', () => {
    expect(variacion('112.00', '100.00')).toEqual({ tipo: 'sube', porcentaje: 12 });
    expect(variacion('50.00', '100.00')).toEqual({ tipo: 'baja', porcentaje: 50 });
    expect(variacion('100.00', '100.00')).toEqual({ tipo: 'igual', porcentaje: 0 });
    expect(variacion('10.00', '0.00')).toEqual({ tipo: 'nuevo', porcentaje: 0 });
    expect(variacion('0.00', '0.00')).toEqual({ tipo: 'igual', porcentaje: 0 });
  });
});

describe('alturaBarra', () => {
  it('escala contra el máximo y deja los ceros en 0', () => {
    expect(alturaBarra('50.00', '100.00')).toBe(50);
    expect(alturaBarra('0.00', '100.00')).toBe(0);
    expect(alturaBarra('5', '0')).toBe(0);
  });
});

describe('promedioMensual', () => {
  it('promedia en centavos y redondea al centavo', () => {
    expect(promedioMensual(['100.00', '200.00', '0.00'])).toBe('100.00');
    expect(promedioMensual(['0.01', '0.01', '0.00'])).toBe('0.01');
    expect(promedioMensual(['10.00', '10.01'])).toBe('10.01');
  });

  it('una serie vacía promedia cero', () => {
    expect(promedioMensual([])).toBe('0.00');
  });
});

describe('haceTiempo', () => {
  const ahora = new Date('2026-11-30T20:00:00Z');

  it('dice «hace un momento» bajo el minuto y ante relojes adelantados', () => {
    expect(haceTiempo('2026-11-30T19:59:30Z', ahora)).toBe('hace un momento');
    expect(haceTiempo('2026-11-30T20:05:00Z', ahora)).toBe('hace un momento');
  });

  it('cuenta minutos, horas y días con su plural', () => {
    expect(haceTiempo('2026-11-30T19:15:00Z', ahora)).toBe('hace 45 min');
    expect(haceTiempo('2026-11-30T19:00:00Z', ahora)).toBe('hace 1 hora');
    expect(haceTiempo('2026-11-30T15:00:00Z', ahora)).toBe('hace 5 horas');
    expect(haceTiempo('2026-11-29T19:00:00Z', ahora)).toBe('hace 1 día');
    expect(haceTiempo('2026-11-20T20:00:00Z', ahora)).toBe('hace 10 días');
  });
});

describe('actividadReciente', () => {
  const pago = (cambios: Partial<Pago>): Pago => ({
    id: 'p',
    polizaId: 'x',
    monto: '10.00',
    fechaPago: '2026-11-30',
    metodo: 'TRANSFERENCIA',
    estado: 'REGISTRADO',
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T10:00:00.000Z',
    ...cambios,
  });

  it('une registros y validaciones por el instante de cada evento, del más reciente al más antiguo', () => {
    const registrados = [
      pago({ id: 'r1', createdAt: '2026-11-30T12:00:00.000Z' }),
      pago({ id: 'r2', createdAt: '2026-11-30T08:00:00.000Z' }),
    ];
    const validados = [
      pago({
        id: 'v1',
        estado: 'VALIDADO',
        createdAt: '2026-11-01T08:00:00.000Z',
        validadoEn: '2026-11-30T10:00:00.000Z',
      }),
    ];

    expect(actividadReciente(registrados, validados, 6)).toEqual([
      { pago: registrados[0], instante: '2026-11-30T12:00:00.000Z' },
      { pago: validados[0], instante: '2026-11-30T10:00:00.000Z' },
      { pago: registrados[1], instante: '2026-11-30T08:00:00.000Z' },
    ]);
  });

  it('se queda con los primeros del límite', () => {
    const registrados = ['01', '02', '03', '04'].map((dia) =>
      pago({ id: dia, createdAt: `2026-11-${dia}T10:00:00.000Z` }),
    );

    expect(actividadReciente(registrados, [], 2).map((evento) => evento.pago.id)).toEqual([
      '04',
      '03',
    ]);
  });
});
